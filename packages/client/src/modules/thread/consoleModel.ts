import { THREAD_STATE, type ThreadCard } from '@app/shared/thread/threadConsole.js';

// The console's own rules, kept apart from the screen so they can be tested:
// the order threads are listed in, how the keyboard moves through them, and
// how a typed @name is completed.

// A display choice, not a measured figure: closed threads are history, so only
// the latest few are listed. The rest stay in the Threads record list.
export const DONE_SHOWN = 5;

// The most threads shown side by side. A display choice: beyond this a pane is
// too narrow to read on a laptop screen.
export const MAX_PANES = 3;

export const STATE_LABEL: Record<ThreadCard['state'], string> = {
  needs_you: 'Needs you',
  running: 'Running',
  idle: 'Idle',
  unstarted: 'Not started',
  stale: 'Stale',
  done: 'Done',
};

/** Threads in list order: by state, most pressing first, then most recently active. */
export function orderThreads(threads: ThreadCard[]): ThreadCard[] {
  const at = (t: ThreadCard) => new Date(t.activeAt).getTime();
  const byState = THREAD_STATE.map((state) =>
    threads.filter((t) => t.state === state).sort((a, b) => at(b) - at(a)),
  );
  return byState.flatMap((group, i) =>
    THREAD_STATE[i] === 'done' ? group.slice(0, DONE_SHOWN) : group,
  );
}

/** The thread one step up or down the list from this one; the first or last from nowhere. */
export function step(order: number[], from: number | null, delta: 1 | -1): number | null {
  if (order.length === 0) return null;
  const index = from === null ? -1 : order.indexOf(from);
  if (index === -1) return (delta === 1 ? order[0] : order[order.length - 1]) ?? null;
  return order[Math.min(order.length - 1, Math.max(0, index + delta))] ?? null;
}

/** A title as it is typed after @: lower case, hyphens for spaces. */
export const handle = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Finish an @name being typed. Null when the text is not a bare @name or
 * nothing fits. The thread's number is used when two titles would read the same.
 */
export function completeName(text: string, threads: ThreadCard[]): string | null {
  const typed = /^@(\S*)$/.exec(text);
  if (!typed) return null;
  const want = (typed[1] ?? '').toLowerCase();
  const match = threads.find((t) => handle(t.title).includes(want));
  if (!match) return null;
  const same = threads.filter((t) => handle(t.title) === handle(match.title)).length > 1;
  return `@${same ? match.id : handle(match.title)} `;
}

/** The one thread the prompt is for: only when exactly one is selected. */
export const targetOf = (selection: number[]): number | null =>
  selection.length === 1 ? (selection[0] ?? null) : null;

/** Whether the caret sits on the first, or the last, line of the text. */
export function caretAtEdge(text: string, caret: number, edge: 'first' | 'last'): boolean {
  return edge === 'first'
    ? !text.slice(0, caret).includes('\n')
    : !text.slice(caret).includes('\n');
}
