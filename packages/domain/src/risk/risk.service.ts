import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { createSystemActor, type Actor } from '@hodor/core';
import type { AgentSession } from '@app/shared/agentSession/agentSession.schemas.js';
import type { RiskRule } from '@app/shared/riskRule/riskRule.schemas.js';
import { alerts } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { approvalService, summarise } from '../approval/approval.service.js';
import { authService } from '../auth/auth.service.js';
import { connectionService } from '../connection/connection.service.js';
import { deployTargetService } from '../deployTarget/deployTarget.service.js';
import { environmentService } from '../environment/environment.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { projectService } from '../project/project.service.js';
import { riskCheckService } from '../riskCheck/riskCheck.service.js';
import { riskRuleService } from '../riskRule/riskRule.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { actionOf, reusedNote, ruleFor, STARTING_RULES, type Action } from './risk.js';
import {
  analyzeRisk,
  describeAction,
  reviewAction,
  reviewStanding,
  suggestRule,
  type Surroundings,
} from './riskAnalyzer.js';
import { forThread } from '../ownCall/context.js';
import { settingService } from '../setting/setting.service.js';
import { readStanding } from './standing.js';

// The gate in front of risky actions.
//
// Every shell command and every outside tool a session is about to use comes
// here first (Claude Code's PreToolUse hook; see the plugin's hooks.json).
// Rules are looked up first, and they are records the operator edits in the
// admin. An action no rule covers goes ahead untouched and nothing is asked of
// a model. One a rule covers gets the check the rule names: the operator, an
// independent agent, a test command, or Mycroft's own analysis of whether it
// is high risk at all. Every action a rule held is kept as a risk check, with
// how it ended and who decided.
//
// Mycroft learns in one direction only: when the operator allows something, it
// may propose a narrower exemption. A proposal is a rule with status
// "proposed" and does nothing until the operator activates it.

const run = promisify(exec);

// PLACEHOLDER, not measured: how long a rule's test command may run.
const TEST_TIMEOUT_MS = 10 * 60_000;
// Display lengths: how much of a test's output is kept on a check and told to
// the session, and how many earlier checks the suggester is shown.
const OUTPUT_KEPT = 2000;
const PAST_SHOWN = 30;

/** What the gate says of a tool call: nothing, or that it may or may not run, and why. */
export type Gate = { decision: 'pass' } | { decision: 'allow' | 'deny'; reason: string };

const NEVER = new Promise<void>(() => undefined);

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// The starting rules are made once, the first time the gate is used. After
// that they are the operator's: one that was retired or deleted is not made
// again, because the check is only whether any starting rule was ever made.
// A rule marked addedLater is the exception: see StartingRule.
let started: Promise<void> | null = null;
function ensureStarting(): Promise<void> {
  started ??= (async () => {
    const actor = await systemActor();
    const all = await riskRuleService.findAll();
    const seeded = all.some((rule) => rule.source === 'seed');
    const named = new Set(all.map((rule) => rule.name));
    for (const { addedLater, ...rule } of STARTING_RULES) {
      if (seeded && !(addedLater && !named.has(rule.name))) continue;
      await riskRuleService.create(
        { ...rule, project_id: null, testCommand: null, source: 'seed' },
        actor,
      );
    }
  })();
  started.catch(() => {
    started = null;
  });
  return started;
}

async function surroundingsOf(session: AgentSession): Promise<Surroundings> {
  const [project, environments, targets, connections] = await Promise.all([
    session.project_id === null ? undefined : projectService.findById(session.project_id),
    environmentService.findAll(),
    deployTargetService.findAll(),
    connectionService.findAll(),
  ]);
  const envName = new Map(environments.map((e) => [e.id, e.name]));
  return {
    project: project?.name ?? null,
    cwd: session.cwd,
    environments: [...environments]
      .sort((a, b) => a.rank - b.rank)
      .map((e) => ({ name: e.name, needsApproval: e.needsApproval })),
    targets: targets.map((t) => ({
      name: t.name,
      environment: envName.get(t.environment_id) ?? 'unknown',
      host: ((host) => (typeof host === 'string' && host ? host : null))(
        (t.settings as Record<string, unknown> | null)?.['host'],
      ),
    })),
    connections: connections
      .filter((c) => c.project_id === null || c.project_id === session.project_id)
      .map((c) => ({ name: c.name, command: c.command })),
  };
}

/** After the operator allowed something: propose a narrower exemption, when there is one. */
async function learn(rule: RiskRule, session: AgentSession, allowed: string): Promise<void> {
  const past = await riskCheckService.findForRule(rule.id, PAST_SHOWN);
  const suggestion = await forThread(session.thread_id, () =>
    suggestRule(
      {
        rule: { name: rule.name, pattern: rule.pattern, reason: rule.reason },
        allowed,
        past: past
          .filter((c) => c.verdict === 'allowed' || c.verdict === 'denied')
          .map((c) => ({
            action: c.action,
            outcome: `${c.verdict} by ${c.decidedBy ?? 'nobody'}`,
          })),
      },
      past.filter((c) => c.verdict === 'denied').map((c) => c.action),
    ),
  );
  if (!suggestion) return;
  const all = await riskRuleService.findAll();
  if (all.some((r) => r.pattern === suggestion.pattern)) return;
  const made = await riskRuleService.create(
    {
      name: suggestion.name,
      category: rule.category,
      tool: rule.tool,
      pattern: suggestion.pattern,
      // The narrowest scope: the project it was seen in. Widening is the operator's.
      project_id: session.project_id,
      check: 'none',
      testCommand: null,
      rank: rule.rank - 1,
      status: 'proposed',
      source: 'mycroft',
      reason: `Proposed after you allowed "${allowed.slice(0, 200)}" under "${rule.name}". ${suggestion.reason}`,
    },
    await systemActor(),
  );
  void noteOwn({
    kind: 'risk_check',
    thread_id: session.thread_id,
    session_id: session.id,
    summary: `Proposed an exemption, "${made.name}", from the rule "${rule.name}": ${suggestion.reason} It does nothing until you activate it under Risk rules.`,
  });
  await alerts.send({
    kind: 'proposal',
    title: 'Mycroft proposes a risk exemption',
    body: `${made.name}: ${suggestion.reason}`,
  });
}

export const riskService = {
  ensureStarting,

  /**
   * Decide whether a session's tool call may run. `gone` resolves when the
   * session stops waiting. Never throws: a gate that fails says so and refuses,
   * since the caller cannot tell a failure from "nothing to check".
   */
  async gate(
    session: AgentSession,
    tool: string,
    input: unknown,
    gone: Promise<void> = NEVER,
  ): Promise<Gate> {
    const action = actionOf(tool, input, session.project_id);
    if (!action) return { decision: 'pass' };
    let rule: RiskRule | undefined;
    try {
      await ensureStarting();
      const rules = await riskRuleService.findAll();
      const hit = ruleFor(rules, action);
      rule = hit ? rules.find((r) => r.id === hit.id) : undefined;
    } catch (error) {
      return {
        decision: 'deny',
        reason: `Mycroft could not look up its risk rules (${error instanceof Error ? error.message : String(error)}), so this was not run. Try again shortly.`,
      };
    }
    if (!rule || rule.check === 'none') return { decision: 'pass' };
    try {
      return await check(session, rule, action, tool, input, gone);
    } catch (error) {
      return {
        decision: 'deny',
        reason: `Mycroft's check of this action under the rule "${rule.name}" failed (${error instanceof Error ? error.message : String(error)}), so it was not run. Try again shortly.`,
      };
    }
  },
};

/** Text shown exactly as it is, in markdown: a fence longer than any run of tildes in it. */
export function codeBlock(text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/~+/g)].map((m) => m[0].length));
  const fence = '~'.repeat(longest + 1);
  return `${fence}\n${text}\n${fence}`;
}

async function check(
  session: AgentSession,
  rule: RiskRule,
  action: Action,
  tool: string,
  input: unknown,
  gone: Promise<void>,
): Promise<Gate> {
  const actor = await systemActor();
  const record = await riskCheckService.create(
    {
      session_id: session.id,
      rule_id: rule.id,
      tool: action.tool,
      action: action.text,
      check: rule.check,
      verdict: 'pending',
      decidedBy: null,
      note: null,
      approval_id: null,
    },
    actor,
  );
  const asking = summarise(tool, input);
  const settle = async (
    verdict: 'allowed' | 'denied' | 'timeout',
    decidedBy: 'operator' | 'agent' | 'tests' | 'analyzer' | null,
    note: string,
  ) => {
    await riskCheckService.update(record.id, { verdict, decidedBy, note }, actor);
    void noteOwn({
      kind: 'risk_check',
      thread_id: session.thread_id,
      session_id: session.id,
      summary: `${verdict === 'allowed' ? 'Let through' : verdict === 'denied' ? 'Refused' : 'Left unanswered'} under "${rule.name}"${decidedBy ? `, by ${decidedBy === 'operator' ? 'you' : `the ${decidedBy}`}` : ''}: ${asking}. ${note}`,
      failed: verdict !== 'allowed',
      detail: { verdict, decided_by: decidedBy },
    });
  };

  // Why it reached the operator, when something other than the rule sent it there.
  let why = '';

  if (rule.check === 'analyzer') {
    // Looked up before asked: exactly this action, analyzed not high risk before.
    const before = await riskCheckService.findAnalyzedLow(rule.id, action.text);
    if (before) {
      await settle('allowed', 'analyzer', reusedNote(before));
      return { decision: 'pass' };
    }
    const verdict = await forThread(session.thread_id, async () =>
      analyzeRisk({
        rule: { name: rule.name, reason: rule.reason },
        tool: action.tool,
        action: action.text,
        around: await surroundingsOf(session),
      }),
    );
    if (!verdict.high) {
      await settle('allowed', 'analyzer', verdict.reason);
      return { decision: 'pass' };
    }
    why = verdict.reason;
  }

  if (rule.check === 'agent') {
    const thread =
      session.thread_id === null ? null : await threadService.findById(session.thread_id);
    const entries =
      session.thread_id === null
        ? []
        : await threadEntryService.findForThreads([session.thread_id]);
    const review = await forThread(session.thread_id, async () =>
      reviewAction({
        rule: { name: rule.name, reason: rule.reason },
        tool: action.tool,
        action: action.text,
        thread: thread?.title ?? null,
        prompts: entries.filter((e) => e.kind === 'prompt').map((e) => e.body),
        around: await surroundingsOf(session),
      }),
    );
    if (review.verdict === 'allow') {
      await settle('allowed', 'agent', review.reason);
      return { decision: 'pass' };
    }
    if (review.verdict === 'deny') {
      await settle('denied', 'agent', review.reason);
      return {
        decision: 'deny',
        reason: `An independent review under the rule "${rule.name}" refused this: ${review.reason}`,
      };
    }
    why = `The reviewer passed it to you: ${review.reason}`;
  }

  if (rule.check === 'tests') {
    if (rule.testCommand?.trim()) {
      try {
        await run(rule.testCommand, {
          cwd: session.cwd,
          timeout: TEST_TIMEOUT_MS,
          env: { ...process.env, MYCROFT_ACTION: action.text, MYCROFT_TOOL: action.tool },
        });
        await settle('allowed', 'tests', `Passed: ${rule.testCommand}`);
        return { decision: 'pass' };
      } catch (error) {
        const detail = error as { stdout?: string; stderr?: string; message?: string };
        const out = `${detail.stdout ?? ''}${detail.stderr ?? ''}`.trim() || detail.message || '';
        await settle('denied', 'tests', `Failed: ${rule.testCommand}\n${out.slice(-OUTPUT_KEPT)}`);
        return {
          decision: 'deny',
          reason: `The check for the rule "${rule.name}" (${rule.testCommand}) failed, so this was not run:\n${out.slice(-OUTPUT_KEPT)}`,
        };
      }
    }
    why = 'The rule asks for a test command and names none.';
  }

  // Standing permission: while the operator has one in force, what would be
  // held for them is read against their terms first. Only what the terms keep
  // for them, or what cannot be placed, still waits.
  const standing = readStanding(await settingService.forUser(), new Date());
  if (standing) {
    const thread =
      session.thread_id === null ? null : await threadService.findById(session.thread_id);
    const entries =
      session.thread_id === null
        ? []
        : await threadEntryService.findForThreads([session.thread_id]);
    const review = await forThread(session.thread_id, async () =>
      reviewStanding({
        terms: standing.terms,
        until: standing.until,
        rule: { name: rule.name, reason: rule.reason },
        tool: action.tool,
        action: action.text,
        thread: thread?.title ?? null,
        prompts: entries.filter((e) => e.kind === 'prompt').map((e) => e.body),
        around: await surroundingsOf(session),
      }),
    );
    if (review.verdict === 'allow') {
      await settle('allowed', 'agent', `Under your standing permission: ${review.reason}`);
      return { decision: 'pass' };
    }
    if (review.verdict === 'deny') {
      await settle('denied', 'agent', `Under your standing permission: ${review.reason}`);
      return {
        decision: 'deny',
        reason: `The operator's standing permission rules this out (rule "${rule.name}"): ${review.reason} Do not try another way to do the same thing; carry on with the rest of the work and say in your reply that this was left undone.`,
      };
    }
    why = `Your standing permission leaves this to you: ${review.reason}`;
  }

  // The operator decides. The request is held open the way a permission
  // request is, and answered from the same place in the console. It leads
  // with what the action is trying to do, in plain English: the analyzer's
  // reason when it gave one, else a short description asked for now.
  const unanalyzed = why.startsWith('The analysis could not be made');
  const described =
    (unanalyzed ? '' : why) ||
    (await forThread(session.thread_id, async () => {
      const thread =
        session.thread_id === null ? null : await threadService.findById(session.thread_id);
      const asks =
        session.thread_id === null
          ? []
          : (await threadEntryService.findForThreads([session.thread_id])).filter(
              (e) => e.kind === 'prompt',
            );
      return describeAction({
        tool: action.tool,
        action: action.text,
        thread: thread?.title ?? null,
        ask: asks.at(-1)?.body ?? null,
      });
    }).catch(() => null));
  // The command in a code block: drawn as markdown, `$VAR...$` became maths and
  // `[^A-Z_]` a footnote (thread 191, 2026-12-27).
  const note = [
    described,
    unanalyzed ? 'Mycroft could not judge its risk in time, so it asks you.' : '',
    `High risk (${rule.name}):`,
    codeBlock(asking),
  ]
    .filter(Boolean)
    .join('\n');
  await agentSessionService.update(session.id, { needs: 'permission', needsNote: note }, actor);
  await alerts.send({
    kind: 'permission',
    title: `${session.title} wants to do something high risk`,
    body: note,
  });
  const approval = await approvalService.open({ session_id: session.id, tool, input }, actor);
  await riskCheckService.update(record.id, { approval_id: approval.id, note: why || null }, actor);
  const wait = approvalService.wait(approval.id, gone);
  await agentSessionService.announce(session.id);
  const outcome = await wait;
  if (typeof outcome === 'object') {
    const said = outcome.message ? ` They said: ${outcome.message}` : '';
    if (outcome.decision === 'allow') {
      await settle('allowed', 'operator', `${why}${said}`.trim());
      void learn(rule, session, action.text).catch(() => undefined);
      return {
        decision: 'allow',
        reason: `The operator allowed this under the rule "${rule.name}".`,
      };
    }
    await settle('denied', 'operator', `${why}${said}`.trim());
    return {
      decision: 'deny',
      reason: `The operator refused this (rule "${rule.name}").${said} Do not try another way to do the same thing.`,
    };
  }
  await approvalService.withdraw(approval.id, actor);
  await agentSessionService.update(session.id, { needs: 'nothing', needsNote: null }, actor);
  await settle(
    'timeout',
    null,
    outcome === 'gone' ? 'The session stopped waiting.' : 'Nobody answered in time.',
  );
  return {
    decision: 'deny',
    reason: `This needs the operator's approval (rule "${rule.name}") and nobody answered in time. It was not run. Say so in your reply and stop; do not try another way to do the same thing.`,
  };
}
