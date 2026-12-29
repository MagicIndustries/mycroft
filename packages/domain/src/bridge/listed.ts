import type { ClaudeAgent } from './claudeCode.js';

// What Claude Code's own listing says of a session Mycroft started in the
// background. Pure.
//
// OBSERVED, not documented (Claude Code 2.1.353, 2026-12-20): a background
// session with a process is listed with its `pid` and a `status` of busy,
// waiting or idle. One whose process has gone (it idled out, or was ended) can
// stay in the listing for days, with no pid and no status, its `state` reading
// "blocked". So a listed session is not by that alone a running one: three of
// three such entries seen had no process. A session Mycroft itself stopped is
// not listed at all.

export type Listed =
  /** No process: not listed, or listed with none. */
  | 'gone'
  /** At work on a turn. */
  | 'busy'
  /** Stopped on something only its own window can answer. */
  | 'waiting'
  /** Its turn is over and its process is still there. */
  | 'idle'
  /** A process, and nothing this code knows how to read about it. */
  | 'unknown';

/**
 * Whether the listing says the session is in the middle of a turn, given what
 * its own record says. Status busy alone is not enough: a session whose turn
 * ended (its Stop hook was heard, so the record reads idle) while a background
 * shell it started was still running stays listed busy, with state blocked,
 * for as long as that shell runs. Seen 2026-12-27: thread 194's session sat
 * like that for three hours, and two messages to it waited for a turn end that
 * had already happened. A record that is a moment behind a prompt just taken
 * reads idle too, but its listing is not blocked.
 */
export function onTurn(agent: ClaudeAgent | undefined, recorded: string | undefined): boolean {
  if (agent?.status !== 'busy') return false;
  return !(agent.state === 'blocked' && recorded === 'idle');
}

export function listed(agent: ClaudeAgent | undefined): Listed {
  if (!agent) return 'gone';
  if (agent.kind === 'background' && agent.pid === undefined) return 'gone';
  // Its status, when it has one, is what it is doing. A finished session with
  // a process can read status idle with state blocked (seen 2026-12-21 on four
  // sessions, none of them at a prompt): the state alone is read only when
  // there is no status.
  if (agent.status === 'busy') return 'busy';
  if (agent.status === 'waiting') return 'waiting';
  if (agent.status === 'idle') return 'idle';
  if (agent.state === 'blocked') return 'waiting';
  return 'unknown';
}

// PLACEHOLDER, not measured: how long a record must have read idle before a
// busy listing is taken for a job the session left running rather than for a
// turn its record has not caught up with. Records were seen a fraction of a
// second behind (2026-12-20); a minute leaves room. Replace from the gap
// between a prompt being taken and its UserPromptSubmit being recorded.
export const OWN_JOB_AFTER_MS = 60_000;

/**
 * Whether a session listed busy is in fact past its turn and waiting on a job
 * it started in the background: its Stop hook was heard (the record reads
 * idle, and has for a while) but its process still runs that job. Seen
 * 2026-12-27 on thread 191: listed busy, state working, its record idle for
 * eleven minutes, while `gh run watch` followed a deploy. It takes mail when
 * the job ends and wakes it; until then the operator is told so, and can
 * interrupt it.
 */
export function onOwnJob(
  agent: ClaudeAgent | undefined,
  recorded: { state: string; since: Date | null } | null | undefined,
  now: number,
): boolean {
  if (agent?.status !== 'busy' || recorded?.state !== 'idle' || !recorded.since) return false;
  return now - recorded.since.getTime() >= OWN_JOB_AFTER_MS;
}

/**
 * The job a session left running when its turn ended: a shell command it
 * started in the background in its latest turn, with no turn since (when such
 * a job ends, Claude Code starts a turn to tell the session). Read from its
 * events, newest first. Null when there is none. Seen 2026-12-27 on thread
 * 191: "stopped" while it watched a deploy to test, which is what the operator
 * needed to be told.
 */
export function jobLeftRunning(
  events: { type: string; payload: unknown }[],
): { command: string } | null {
  for (const e of events) {
    if (e.type === 'hook.UserPromptSubmit' || e.type === 'hook.SessionStart') return null;
    if (e.type !== 'hook.PreToolUse') continue;
    const input = ((e.payload ?? {}) as Record<string, unknown>)['tool_input'] as
      | Record<string, unknown>
      | undefined;
    if (input?.['run_in_background'] === true && typeof input['command'] === 'string')
      return { command: input['command'].replace(/^cd [^;&]+[;&]+\s*/, '').trim() };
  }
  return null;
}
