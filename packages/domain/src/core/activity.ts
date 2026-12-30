// What a piece of work's worker has been doing, read from the events its
// session records centrally as it goes (session_event: every tool it uses,
// every turn it ends, every permission it asks). The operator, 2026-12-30,
// after asking whether an import was still running and being told "it has
// not reported anything back yet, so I can't say": Mycroft should be able to
// check the latest to find out where something is up to. The core was shown
// only a piece's state and its last result, never this. Pure: the events are
// handed in.

/** One recorded event of a worker's session, as far as this reads it. */
export interface WorkerEvent {
  type: string;
  payload: unknown;
  createdAt: Date;
}

// DISPLAY CHOICES, not measured: how many of the worker's latest steps the
// core is shown, and how much of each.
export const STEPS_SHOWN = 6;
const STEP_CHARS = 160;

// PLACEHOLDER, not measured: how long with no recorded step before the core
// is told the worker may have stopped. A long-running command (an import, a
// build) records nothing while it runs, so this only words the line; it
// decides nothing. Replace from how long real workers go quiet.
export const QUIET_MS = 15 * 60_000;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
const clip = (text: string) => (text.length > STEP_CHARS ? `${text.slice(0, STEP_CHARS)}…` : text);

/** How long ago, in plain words. */
export function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s} seconds ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} minutes ago`;
  return `${Math.round(m / 60)} hours ago`;
}

/** One event as a step in the worker's own terms; null for one that says nothing of the work. */
export function stepOf(event: WorkerEvent): string | null {
  const p = (event.payload ?? {}) as Record<string, unknown>;
  const input = (p['tool_input'] ?? {}) as Record<string, unknown>;
  const tool = typeof p['tool_name'] === 'string' ? p['tool_name'] : null;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? oneLine(v) : null);
  if (event.type === 'hook.PreToolUse' && tool) {
    const what =
      str(input['description']) ??
      str(input['command']) ??
      str(input['file_path']) ??
      str(input['pattern']) ??
      str(input['prompt']);
    return clip(what ? `${tool}: ${what}` : tool);
  }
  if (event.type === 'hook.PermissionRequest')
    return clip(`asked permission${tool ? ` to use ${tool}` : ''}`);
  if (event.type === 'hook.Stop') return 'ended a turn';
  return null;
}

/**
 * Where a piece under way is up to, from its worker's latest events (newest
 * first). Null when nothing is recorded for it yet.
 */
export function activityText(events: readonly WorkerEvent[], now: Date): string | null {
  const steps = events.flatMap((e) => {
    const step = stepOf(e);
    return step ? [{ step, at: e.createdAt }] : [];
  });
  const last = steps[0];
  if (!last) return null;
  const since = now.getTime() - last.at.getTime();
  const head =
    since > QUIET_MS
      ? `its worker's last recorded step was ${ago(since)} (a long command records nothing while it runs)`
      : `its worker is active, last step ${ago(since)}`;
  const shown = steps
    .slice(0, STEPS_SHOWN)
    .map((s) => `${ago(now.getTime() - s.at.getTime())}: ${s.step}`);
  return `${head}. Latest steps, newest first: ${shown.join(' | ')}`;
}
