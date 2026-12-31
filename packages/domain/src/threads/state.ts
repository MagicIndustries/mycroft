import type { CoreThreadState, ThreadState } from '@app/shared/thread/threadConsole.js';

// The parts of a thread that are worked out, not stored: its state, a first
// title, the name its sessions go by, and which thread a typed name means.
// Pure, so the rules can be read and tested without a database.

// PLACEHOLDER, not measured: a thread nobody and nothing has touched for this
// long is called stale. There is no data yet on how long the operator's threads
// really sit; replace it from the gaps seen between activity once there is.
export const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export interface StateFacts {
  closedAt: Date | null;
  standing: boolean;
  activeAt: Date;
  workers: { state: string; needs: string }[];
  /** Things its sessions are waiting on the operator for. */
  needs: number;
  /** A prompt is being handed to a session right now. */
  starting: boolean;
  /** A question or something Mycroft wants looked at waits on the operator. */
  blocked: boolean;
  /** Something went wrong that is Mycroft's to put right, not the operator's to answer. */
  trouble?: boolean;
  /** A prompt is held only until there is room for another session; nothing is wanted of the operator. */
  waiting?: boolean;
  /** It has been given at least one prompt. */
  prompted: boolean;
}

/**
 * A thread's state, most pressing first: closed wins, then anything waiting on
 * the operator, then work under way. A standing thread never goes stale.
 */
export function threadState(facts: StateFacts, now: Date): ThreadState {
  if (facts.closedAt) return 'done';
  if (
    facts.blocked ||
    facts.needs > 0 ||
    facts.workers.some((w) => w.needs === 'question' || w.needs === 'permission')
  )
    return 'needs_you';
  if (facts.trouble || facts.workers.some((w) => w.needs === 'failure')) return 'stuck';
  if (facts.starting || facts.workers.some((w) => w.state === 'working')) return 'running';
  if (facts.waiting) return 'waiting';
  if (!facts.prompted && facts.workers.length === 0) return 'unstarted';
  if (!facts.standing && now.getTime() - facts.activeAt.getTime() > STALE_AFTER_MS) return 'stale';
  return 'idle';
}

/**
 * How a thread Mycroft's core speaks for stands, from its work items and its
 * deliveries; its sessions are never read. Most pressing first, as for any
 * thread: something waiting on the operator, then a problem, then work under
 * way, then work the operator held; otherwise it is quiet.
 */
export function coreState(facts: {
  closedAt: Date | null;
  items: { state: string }[];
  /** Questions waiting on the operator in the thread. */
  questions: number;
  /**
   * Finished work of the thread is on its way to delivered (pushed, checks
   * running, being reviewed, being fixed): Mycroft holds it, so the thread is
   * at work, never quiet.
   */
  delivering?: boolean;
  /**
   * Workers of its pieces that are blocked until the operator allows
   * something. The one thing read from a session here: a piece held this way
   * is still "working" by its own record, and nothing else would say it waits
   * (thread 595, 2026-12-31: a worker sat an hour on a request nobody saw).
   */
  permissions?: number;
}): CoreThreadState {
  const any = (state: string) => facts.items.some((i) => i.state === state);
  if (facts.closedAt) return 'quiet';
  if (facts.questions > 0 || (facts.permissions ?? 0) > 0 || any('needs_operator'))
    return 'needs_you';
  if (any('problem')) return 'problem';
  if (any('working') || facts.delivering) return 'working';
  if (any('held')) return 'held';
  return 'quiet';
}

/**
 * The same, in the words every thread's state is given in, for a console that
 * knows only those. There is no word there for held: it reads as idle, and
 * `coreState` on the card says which it is. Work that is only waiting to
 * start reads as waiting.
 */
export function coreThreadState(
  core: CoreThreadState,
  items: { state: string }[],
  closedAt: Date | null = null,
): ThreadState {
  if (closedAt) return 'done';
  if (core === 'needs_you') return 'needs_you';
  if (core === 'problem') return 'stuck';
  if (core === 'working') return 'running';
  if (core === 'quiet' && items.some((i) => i.state === 'waiting')) return 'waiting';
  return 'idle';
}

/**
 * Whether a thread's work stopped and the operator has not looked at it since.
 * Only the operator's own work threads are marked: Mycroft's own threads and
 * helpers start and stop all the time. One that is at work again is not marked
 * until it next stops.
 */
export function finishedUnseen(thread: {
  state: ThreadState;
  owner: string;
  kind: string;
  stoppedAt: Date | null;
  seenAt: Date | null;
}): boolean {
  if (thread.owner !== 'operator' || thread.kind !== 'work') return false;
  if (
    thread.state !== 'idle' &&
    thread.state !== 'needs_you' &&
    thread.state !== 'stuck' &&
    thread.state !== 'done'
  )
    return false;
  if (thread.stoppedAt === null) return false;
  return thread.seenAt === null || thread.stoppedAt.getTime() > thread.seenAt.getTime();
}

// A title until the titling model answers, and for good if it does not: the
// opening words of what was typed. The lengths are a display choice (a title
// has to fit one line of the thread list), not a measured figure.
export function firstTitle(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 8).join(' ');
  return words.length > 60 ? `${words.slice(0, 57)}…` : words;
}

// How much of what was asked of another thread is repeated to a session that
// is only being told about it: enough to know which work is meant. A display
// length, like a title's.
const BRIEF = 300;

/**
 * What a piece of work is, in brief: its first line, cut short. Used when a
 * session is told about work that is NOT its own. The whole of the ask is
 * never sent with such a notice: a session handed a full set of instructions
 * carries them out, whatever the sentence around them says (seen 2026-12-20,
 * when a thread did the work that had just been split out of it).
 */
export function brief(text: string): string {
  const line = (text.trim().split('\n')[0] ?? '').replace(/\s+/g, ' ').trim();
  return line.length > BRIEF ? `${line.slice(0, BRIEF - 1)}…` : line;
}

/**
 * What a thread that was waited on reported when it finished, read back out of
 * the message its parent's session was sent ("Mycroft: the thread "X", which
 * split out of this one ... Its last report: ..."). Null for any other message,
 * and for one that left no report.
 */
export function reportBack(message: string): { thread: string; report: string } | null {
  const found =
    /^Mycroft: the thread "([^"]+)", which split out of this one[^\n]*\nIts last report:\n([\s\S]+)$/.exec(
      message.trim(),
    );
  return found ? { thread: found[1] ?? '', report: (found[2] ?? '').trim() } : null;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/, '');

/** The bus name of a thread's nth session: stable, readable, and unique to the thread. */
export function sessionName(threadId: number, title: string, earlier: number): string {
  const base = `t${threadId}-${slug(title) || 'thread'}`;
  return earlier === 0 ? base : `${base}-${earlier + 1}`;
}

export type Match<T> = { one: T } | { none: true } | { many: T[] };

/**
 * Which of these a typed name means: a number is an id; otherwise the name
 * (hyphens standing for spaces) must appear in the title. An exact title wins
 * over a partial one.
 */
export function matchByName<T extends { id: number }>(
  term: string,
  rows: T[],
  nameOf: (row: T) => string,
): Match<T> {
  if (/^\d+$/.test(term)) {
    const row = rows.find((r) => r.id === Number(term));
    return row ? { one: row } : { none: true };
  }
  const want = term.toLowerCase().replace(/-/g, ' ');
  const flat = (row: T) => nameOf(row).toLowerCase().replace(/-/g, ' ');
  const exact = rows.filter((r) => flat(r) === want);
  if (exact.length === 1 && exact[0]) return { one: exact[0] };
  const partial = rows.filter((r) => flat(r).includes(want));
  if (partial.length === 1 && partial[0]) return { one: partial[0] };
  return partial.length === 0 ? { none: true } : { many: partial };
}

// PLACEHOLDER, not measured: how long a message may wait to reach a session
// before the operator is told. A turn of the sessions seen so far has run from
// seconds to some minutes; half an hour waiting is longer than one plausibly
// takes. Replace it from how long delivered messages really waited.
export const STUCK_MAIL_AFTER_MS = 30 * 60_000;

const clockOf = (at: Date) =>
  at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/**
 * Why the operator is told about mail that has not reached a thread's session,
 * or null when nothing has waited long enough. Seen 2026-12-27: two messages
 * to thread 194 waited three hours for a turn that had already ended, and
 * nothing in the console said so.
 */
export function stuckMail(
  mail: { since: Date } | null,
  session: { state: string; since: Date | null } | null,
  now: Date,
): string | null {
  if (!mail || now.getTime() - mail.since.getTime() < STUCK_MAIL_AFTER_MS) return null;
  const where = session
    ? `: the session has been ${session.state}${session.since ? ` since ${clockOf(session.since)}` : ''}`
    : '';
  return `Your message from ${clockOf(mail.since)} hasn't reached its session${where}. Mycroft keeps trying to hand it over every two minutes.`;
}

/**
 * Where a line typed in a closed thread goes. A closed thread takes no more
 * prompts; one that split out of another hands it to that one, which is where
 * its work went back to (the operator, 2026-12-27). One at the top, or whose
 * parent is closed too, has nowhere to send it.
 */
export function closedPrompt(
  closed: { title: string },
  parent: { id: number; title: string; closedAt: Date | null } | null,
  text: string,
): { to: number; text: string; said: string } | { refused: string } {
  if (!parent || parent.closedAt)
    return {
      refused: `"${closed.title}" is closed, so it takes no more prompts. /reopen opens it again.`,
    };
  return {
    to: parent.id,
    text: `About "${closed.title}": ${text}`,
    said: `"${closed.title}" is closed, so this went to "${parent.title}", the thread it came from.`,
  };
}
