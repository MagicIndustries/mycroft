import type { PlanStepState } from '@app/shared/planStep/planStep.constants.js';
import type { WorkItemState } from '@app/shared/workItem/workItem.constants.js';

// What the side panel shows of a thread Mycroft's core speaks for: its work
// list and its brief, shaped from the core's record. Plain functions, so the
// wording and the order are tested without a browser.

/** The side panel's tabs. A core thread has all four; any other thread the last two. */
export type PanelTab = 'work' | 'brief' | 'output' | 'thread';

export const CORE_TABS: readonly PanelTab[] = ['work', 'brief', 'output', 'thread'];
export const PLAIN_TABS: readonly PanelTab[] = ['thread', 'output'];

/** A tab's name on screen. The telemetry tab is "Stats" on a core thread only. */
export function tabLabel(tab: PanelTab, core: boolean): string {
  if (tab === 'work') return 'Work list';
  if (tab === 'brief') return 'Brief';
  if (tab === 'output') return 'Output';
  return core ? 'Stats' : 'Thread';
}

/**
 * The tab a thread's panel shows. A core thread keeps its own choice, which
 * the browser remembers, and starts on the work list; any other thread
 * follows the one choice the browser remembers for them all, as before.
 */
export function tabFor(
  thread: { id: number; core: boolean } | null,
  chosen: Readonly<Record<number, PanelTab>>,
  plain: PanelTab,
): PanelTab {
  if (!thread?.core) return plain;
  return chosen[thread.id] ?? 'work';
}

/** A core thread and the tab its panel was last left on. */
export type CoreTabChoice = readonly [threadId: number, tab: PanelTab];

// How many core threads keep their choice of tab in the browser. A placeholder,
// not a measured number: enough that the threads in use are all remembered,
// few enough that what is kept stays small. Whatever the operator turns out to
// keep open at once would replace it.
export const CORE_TABS_KEPT = 50;

/**
 * The choices of tab as the browser kept them, the latest choice first.
 * Anything that is not a thread's number with one of the tabs is left out, so
 * what an older console wrote, or something else entirely, does no harm.
 */
export function coreTabsFrom(kept: string | null): CoreTabChoice[] {
  if (!kept) return [];
  let read: unknown;
  try {
    read = JSON.parse(kept);
  } catch {
    return [];
  }
  if (!Array.isArray(read)) return [];
  const out: CoreTabChoice[] = [];
  for (const entry of read) {
    if (!Array.isArray(entry)) continue;
    const [id, tab] = entry as unknown[];
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) continue;
    const known = CORE_TABS.find((t) => t === tab);
    if (!known || out.some(([seen]) => seen === id)) continue;
    out.push([id, known]);
  }
  return out.slice(0, CORE_TABS_KEPT);
}

/** The choices with one more made: it goes first, and the oldest beyond `keep` are dropped. */
export function withCoreTab(
  choices: readonly CoreTabChoice[],
  threadId: number,
  tab: PanelTab,
  keep: number = CORE_TABS_KEPT,
): CoreTabChoice[] {
  return [[threadId, tab] as const, ...choices.filter(([id]) => id !== threadId)].slice(
    0,
    Math.max(1, keep),
  );
}

/** The choices by thread, as `tabFor` reads them. */
export const coreTabsByThread = (
  choices: readonly CoreTabChoice[],
): Readonly<Record<number, PanelTab>> => Object.fromEntries(choices);

/**
 * How many pieces of work are under way across the console: the pieces at work
 * in the threads Mycroft's core speaks for, and the sessions working anywhere
 * else. A core thread's own sessions are left out, since its pieces already
 * count them. Null when there is no core thread, or the server does not yet
 * say how many pieces each has under way: the count is then of sessions, as before.
 */
export function piecesUnderWay(
  threads: readonly {
    core: boolean;
    underWay?: number | undefined;
    workers: readonly { state: string }[];
  }[],
  /** Every session working now, whichever thread it is for. */
  sessionsWorking: number,
): number | null {
  const core = threads.filter((t) => t.core);
  if (core.length === 0 || core.some((t) => t.underWay === undefined)) return null;
  const pieces = core.reduce((sum, t) => sum + (t.underWay ?? 0), 0);
  const theirs = core.reduce(
    (sum, t) => sum + t.workers.filter((w) => w.state === 'working').length,
    0,
  );
  return pieces + Math.max(0, sessionsWorking - theirs);
}

/**
 * "1 piece of work under way", "3 pieces of work under way"; with the limit
 * the operator keeps on how much may be at work at once, "3 of 6 pieces of
 * work under way", so the top bar shows how much room is left as it did when
 * it counted sessions.
 */
export const underWayWords = (count: number, limit: number | null = null): string =>
  limit === null
    ? `${count} ${count === 1 ? 'piece' : 'pieces'} of work under way`
    : `${count} of ${limit} pieces of work under way`;

/** One thing waiting on the operator, as far as a thread's row asks. */
export interface WaitingLike {
  thread_id: number | null;
  question: { question: string; status: string; options: readonly { label: string }[] } | null;
}

/**
 * What Mycroft is asking the operator in a thread, in full and in its own
 * words: each open question with its choices, oldest first. The row's panel
 * shows them whole, so the ask can be read without opening the thread.
 */
export function coreAsksFor(
  waiting: readonly WaitingLike[],
  threadId: number,
): { question: string; choices: string[] }[] {
  return waiting.flatMap((item) =>
    item.thread_id === threadId && item.question && item.question.status === 'open'
      ? [{ question: item.question.question, choices: item.question.options.map((o) => o.label) }]
      : [],
  );
}

type Mark = { shape: string; word: string; tone: string };

/** A work item's state in plain words, with the console's usual marks and colours. */
export const WORK_MARK: Record<WorkItemState, Mark> = {
  waiting: { shape: '○', word: 'waiting', tone: 'text-muted-foreground' },
  working: { shape: '◐', word: 'working', tone: 'text-primary' },
  done: { shape: '●', word: 'done', tone: 'text-success' },
  problem: { shape: '✕', word: 'problem', tone: 'text-destructive' },
  needs_operator: { shape: '!', word: 'needs you', tone: 'text-warning' },
  held: { shape: '⏸', word: 'held', tone: 'text-muted-foreground' },
  set_aside: { shape: '⊘', word: 'set aside', tone: 'text-muted-foreground' },
};

/** A plan step's state as the brief's checklist says it. */
export const STEP_MARK: Record<PlanStepState, Mark> = {
  waiting: { shape: '○', word: 'waiting', tone: 'text-muted-foreground' },
  started: { shape: '◐', word: 'in progress', tone: 'text-primary' },
  done: { shape: '●', word: 'done', tone: 'text-success' },
  failed: { shape: '✕', word: 'problem', tone: 'text-destructive' },
  cancelled: { shape: '–', word: 'cancelled', tone: 'text-muted-foreground' },
  held: { shape: '⏸', word: 'needs you', tone: 'text-warning' },
  set_aside: { shape: '⊘', word: 'set aside', tone: 'text-muted-foreground' },
};

export interface WorkItemLike {
  id: number;
  title: string;
  state: WorkItemState;
  replaces_id: number | null;
  /** Why it stands as it does, when there is a reason on record. */
  note?: string | null;
  /** When it ended, however it ended. */
  finished_at?: string | null;
}

export interface WorkRow {
  id: number;
  title: string;
  state: WorkItemState;
  /** It was started again after the operator changed what they asked for. */
  restarted: boolean;
  setAside: boolean;
  /** What it waits for, in words: only for a piece still to start. */
  waitsFor: string | null;
}

/**
 * A thread's work items as rows: the newest first, so the latest is in view
 * without scrolling, and whatever was set aside at the bottom. A row's place
 * depends only on when it was added and whether it was set aside, so a change
 * of state (waiting to working to done) never moves it.
 */
export function workRows(items: readonly WorkItemLike[]): WorkRow[] {
  const rows = items
    .map((item) => ({
      id: item.id,
      title: item.title,
      state: item.state,
      restarted: item.replaces_id !== null,
      setAside: item.state === 'set_aside',
      waitsFor: item.state === 'waiting' ? (item.note ?? null) : null,
    }))
    .sort((a, b) => b.id - a.id);
  return [...rows.filter((row) => !row.setAside), ...rows.filter((row) => row.setAside)];
}

export interface StepLike {
  plan_id: number;
  key: string;
  ask: string;
  result: string | null;
}

/** What a plan step was asked to do and, once it has one, what came of it. */
export function stepDetail(
  steps: readonly StepLike[],
  planId: number,
  key: string,
): { ask: string; result: string | null } | null {
  const step = steps.find((s) => s.plan_id === planId && s.key === key);
  return step ? { ask: step.ask, result: step.result } : null;
}

/** How a thread Mycroft's core speaks for stands, as its card in the list says it. */
export type CoreCardState = 'working' | 'needs_you' | 'problem' | 'held' | 'quiet';

/**
 * The word on a core thread's card in the list: working, needs you, has a
 * problem, held. Nothing when the thread is quiet, or is not the core's.
 */
export function coreCardWord(
  state: CoreCardState | undefined,
): { word: string; tone: string } | null {
  if (state === 'working') return { word: 'working', tone: 'text-primary' };
  if (state === 'needs_you') return { word: 'needs you', tone: 'text-warning' };
  if (state === 'problem') return { word: 'has a problem', tone: 'text-destructive' };
  if (state === 'held') return { word: 'held', tone: 'text-muted-foreground' };
  return null;
}

/** How a core thread stands, said once: under its title and on its card in the list. */
export interface CoreStatus {
  /** The state in a word or two: "Working", "Needs you", "Has a problem", "Held by you", "Quiet". */
  head: string;
  /** What that means here, when there is something to add. */
  detail: string | null;
  /** The two together, as one sentence. */
  line: string;
  mark: string;
  tone: string;
}

const pieces = (n: number) => (n === 1 ? '1 piece' : `${n} pieces`);

/** A reason on record, cut to its first sentence without the full stop. */
function firstSentence(text: string): string {
  const line = (text.trim().split('\n')[0] ?? '').trim();
  const end = line.search(/[.!?](\s|$)/);
  const sentence = end > 0 ? line.slice(0, end) : line;
  return sentence.length > 140 ? `${sentence.slice(0, 139)}…` : sentence;
}

/** What went wrong with a piece, as part of a sentence: `"Count to 60" ended twice with nothing to show`. */
function problemSaid(item: WorkItemLike): string {
  const why = item.note ? firstSentence(item.note) : '';
  if (!why) return `"${item.title}" came to a problem`;
  // The reasons on record speak of the piece as "It": the title takes its place.
  if (/^it\s/i.test(why)) return `"${item.title}" ${why.slice(3)}`;
  return `"${item.title}": ${why}`;
}

/**
 * When a piece came to its problem, as the end of a sentence: ", at 14:05"
 * today, ", on 29 Dec at 14:05" on any other day. Nothing when no time is on
 * record. Without it an old failure reads as one that has just happened.
 */
function whenSaid(at: string | null | undefined, now: Date): string {
  const then = at ? new Date(at) : null;
  if (!then || Number.isNaN(then.getTime())) return '';
  const clock = then.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (then.toDateString() === now.toDateString()) return `, at ${clock}`;
  const day = then.toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `, on ${day} at ${clock}`;
}

/**
 * The one sentence that says how a thread Mycroft's core speaks for stands,
 * from its `coreState` and its work items. Nothing in it is about sessions,
 * models or agents. `items` is null until the work list has been read: the
 * sentence is then the state alone, and never a guess.
 */
export function coreStatus(
  state: CoreCardState | undefined,
  items: readonly WorkItemLike[] | null,
  facts: { asks?: number; closed?: boolean; now?: Date } = {},
): CoreStatus {
  const of = (wanted: WorkItemState) => (items ?? []).filter((i) => i.state === wanted);
  const said = (head: string, detail: string | null, mark: string, tone: string): CoreStatus => ({
    head,
    detail,
    line: detail ? `${head}: ${detail}` : head,
    mark,
    tone,
  });
  if (facts.closed) return said('Closed', null, '✓', 'text-muted-foreground');
  if (state === 'needs_you') {
    const asks = Math.max(facts.asks ?? 0, of('needs_operator').length, 1);
    return said('Needs you', asks === 1 ? '1 question' : `${asks} questions`, '!', 'text-warning');
  }
  if (state === 'problem') {
    const wrong = of('problem').sort((a, b) => b.id - a.id);
    const first = wrong[0];
    const detail = !first
      ? null
      : wrong.length === 1
        ? `${problemSaid(first)}${whenSaid(first.finished_at, facts.now ?? new Date())}`
        : `${pieces(wrong.length)} came to a problem`;
    return said('Has a problem', detail, '✕', 'text-destructive');
  }
  if (state === 'working') {
    const under = of('working').length;
    const waiting = of('waiting').length;
    const detail =
      under === 0
        ? null
        : `${pieces(under)} under way${waiting > 0 ? `, ${waiting} waiting to start` : ''}`;
    return said('Working', detail, '◐', 'text-primary');
  }
  if (state === 'held') return said('Held by you', null, '⏸', 'text-muted-foreground');
  if (items === null) return said('Quiet', null, '○', 'text-muted-foreground');
  const live = items.filter((i) => i.state !== 'set_aside');
  const waiting = of('waiting').length;
  const detail =
    live.length === 0
      ? 'nothing started yet'
      : waiting > 0
        ? `${pieces(waiting)} waiting to start`
        : 'everything asked for is done';
  return said('Quiet', detail, '○', 'text-muted-foreground');
}
