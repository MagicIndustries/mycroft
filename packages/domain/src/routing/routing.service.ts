import { noteOwn } from '../orchestrator/own.js';
import { currentThread } from '../ownCall/context.js';
import { createSystemActor, type Actor } from '@hodor/core';
import type {
  RouteRequest,
  RouteSuggestion,
} from '@app/shared/routeDecision/routeDecision.schemas.js';
import { authService } from '../auth/auth.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { projectService } from '../project/project.service.js';
import { routeDecisionService } from '../routeDecision/routeDecision.service.js';
import { claudeJudge, judgeModel } from './judge.js';
import { AGENT_PURPOSE } from '@app/shared/agentSession/agentSession.constants.js';
import { modelPreferenceService } from '../modelPreference/modelPreference.service.js';
import { quotaService } from '../quota/quota.service.js';
import { choose, PROPOSED_LOCAL, STARTING_TIERS } from './tiers.js';

// The router: given a task, which model should run it. The choice is made by a
// judge reading the catalogue's own guidance, so changing what a model is used
// for is an edit to a ModelOption row, not to this file. Every question asked
// is recorded with its answer, which is what later tuning reads.

// The catalogue a fresh install starts with. The guidance is a first wording of
// the operator's stated preference (2026-12-07) and is meant to be edited under
// Models; nothing reads these strings once the rows exist.
const STARTING_CATALOGUE = [
  {
    name: 'haiku',
    guidance:
      'Lookups, summaries, renames, small mechanical edits and anything else that needs little reasoning.',
  },
  {
    name: 'sonnet',
    guidance:
      'Routine, well-specified coding: a feature or fix that follows existing patterns, tests, a refactor with a clear plan.',
  },
  {
    name: 'opus',
    guidance:
      'Larger or ambiguous coding work: changes across many files that need design judgement, and code review.',
  },
  {
    name: 'fable',
    guidance:
      'Coding spikes, hard debugging, architecture and complex problems where being right matters more than cost.',
  },
];

async function catalogue() {
  const { total } = await modelOptionService.findMany({
    page: 1,
    pageSize: 1,
    sortBy: 'id',
    sortDir: 'asc',
  });
  if (total === 0) {
    const system = createSystemActor((await authService.seedSystem()).user_id);
    for (const option of STARTING_CATALOGUE)
      await modelOptionService.create(
        { ...option, runtime: 'claude_code', modelRef: option.name, endpoint: null, enabled: true },
        system,
      );
  }
  return modelOptionService.findEnabled();
}

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// The starting tiers are made once. After that they are the operator's: one
// that was retired or deleted is not made again.
let tiered: Promise<void> | null = null;
function ensureStartingTiers(): Promise<void> {
  tiered ??= (async () => {
    if ((await modelPreferenceService.everSeeded()) > 0) return;
    const actor = await systemActor();
    const models = await modelOptionService.findAll();
    for (const purpose of AGENT_PURPOSE)
      for (const [index, names] of STARTING_TIERS[purpose].entries())
        for (const name of names) {
          const model = models.find((m) => m.name === name);
          if (!model) continue;
          await modelPreferenceService.create(
            {
              purpose,
              model_id: model.id,
              tier: index + 1,
              status: 'active',
              source: 'seed',
              basis: 'untested',
              notes:
                'A starting order, not tested: it puts into a record what the catalogue guidance already said. Change it as the models are compared at this kind of work.',
            },
            actor,
          );
        }
    for (const local of PROPOSED_LOCAL)
      for (const model of models.filter((m) => m.runtime === local.runtime))
        await modelPreferenceService.create(
          {
            purpose: local.purpose,
            model_id: model.id,
            tier: local.tier,
            status: 'proposed',
            source: 'seed',
            basis: 'untested',
            notes:
              'Proposed, not in use: a model that runs at no cost is where this work should go if it does it well enough, and nothing has shown that yet. Make it active to try it.',
          },
          actor,
        );
  })();
  tiered.catch(() => {
    tiered = null;
  });
  return tiered;
}

export const routingService = {
  /**
   * Ask the router which model should run a task. Returns null when the project
   * does not exist, and an error when it could not choose; both the answer and
   * the failure are recorded.
   */
  async suggest(
    input: RouteRequest,
    actor: Actor,
    // Only models of this runtime are chosen among: a piece of work of the
    // core's runs on Claude Code's models only (core.service's modelFor), so
    // the router must not hand it one of another runtime either.
    only?: { runtime: string },
  ): Promise<RouteSuggestion | { error: string } | null> {
    const project =
      input.project_id === undefined ? undefined : await projectService.findById(input.project_id);
    if (input.project_id !== undefined && !project) return null;

    const options = (await catalogue()).filter((o) => !only || o.runtime === only.runtime);
    await ensureStartingTiers();
    const started = Date.now();
    // Records first. What the work is for picks the models preferred for it,
    // and an account past its spill point moves the work down the tiers. A
    // model is asked only when a tier holds several, or nothing is preferred.
    const purpose = input.purpose ?? null;
    const spill = await quotaService.spilling().catch(() => null);
    const preferences = purpose
      ? (await modelPreferenceService.findAll())
          .filter((p) => p.purpose === purpose && p.status === 'active')
          .flatMap((p) => {
            const model = options.find((o) => o.id === p.model_id);
            return model ? [{ model: model.name, tier: p.tier }] : [];
          })
      : [];
    const choice = choose(
      purpose,
      preferences,
      // Only Claude Code's models count against the account sessions are signed in to.
      options.map((o) => ({
        name: o.name,
        spilling: spill !== null && o.runtime === 'claude_code',
      })),
      spill,
    );
    const asked = !('pick' in choice);
    const among = 'ask' in choice ? options.filter((o) => choice.ask.includes(o.name)) : options;
    const judged =
      options.length === 0
        ? ({ ok: false, out: 'No models are enabled in the catalogue.' } as const)
        : 'pick' in choice
          ? ({ ok: true, model: choice.pick, reason: choice.why } as const)
          : await claudeJudge({
              task: input.body,
              ...(project ? { project: project.name } : {}),
              options: among,
            });
    // What the records said goes on record with what the judge said.
    const answer =
      judged.ok && 'ask' in choice
        ? { ...judged, reason: `${choice.why} Of those: ${judged.reason}` }
        : judged.ok && 'open' in choice && spill
          ? {
              ...judged,
              reason: `${judged.reason} (${spill}; nothing is preferred for this work, so it was not moved.)`,
            }
          : judged;
    const durationMs = Date.now() - started;
    const chosen = answer.ok ? options.find((o) => o.name === answer.model) : undefined;
    const decision = await routeDecisionService.create(
      {
        prompt: input.body,
        project_id: project?.id ?? null,
        suggested_id: chosen?.id ?? null,
        reason: answer.ok ? answer.reason : answer.out,
        judge: asked ? `claude_code:${judgeModel()}` : 'preference tier',
        durationMs,
      },
      actor,
    );
    void noteOwn({
      kind: 'route_model',
      thread_id: currentThread(),
      summary: chosen
        ? `Chose the model ${chosen.name} for a task${project ? ` in ${project.name}` : ''}: ${answer.ok ? answer.reason : ''}`
        : `Could not choose a model: ${answer.ok ? `unknown model ${answer.model}` : answer.out.slice(0, 300)}`,
      failed: !chosen,
      durationMs,
      detail: { route_id: decision.id },
    });
    if (!answer.ok) return { error: answer.out };
    if (!chosen) return { error: `The judge named an unknown model: ${answer.model}` };
    return { id: decision.id, model: chosen.name, reason: answer.reason, durationMs };
  },
};
