import { noteOwn } from '../orchestrator/own.js';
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

export const routingService = {
  /**
   * Ask the router which model should run a task. Returns null when the project
   * does not exist, and an error when it could not choose; both the answer and
   * the failure are recorded.
   */
  async suggest(
    input: RouteRequest,
    actor: Actor,
  ): Promise<RouteSuggestion | { error: string } | null> {
    const project =
      input.project_id === undefined ? undefined : await projectService.findById(input.project_id);
    if (input.project_id !== undefined && !project) return null;

    const options = await catalogue();
    const started = Date.now();
    const answer =
      options.length === 0
        ? ({ ok: false, out: 'No models are enabled in the catalogue.' } as const)
        : await claudeJudge({
            task: input.body,
            ...(project ? { project: project.name } : {}),
            options,
          });
    const durationMs = Date.now() - started;
    const chosen = answer.ok ? options.find((o) => o.name === answer.model) : undefined;
    const decision = await routeDecisionService.create(
      {
        prompt: input.body,
        project_id: project?.id ?? null,
        suggested_id: chosen?.id ?? null,
        reason: answer.ok ? answer.reason : answer.out,
        judge: `claude_code:${judgeModel()}`,
        durationMs,
      },
      actor,
    );
    void noteOwn({
      kind: 'route_model',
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
