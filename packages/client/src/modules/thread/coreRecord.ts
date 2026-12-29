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
 * The tab a thread's panel shows. A core thread keeps its own choice for as
 * long as the console is open and starts on the work list; any other thread
 * follows the one choice the browser remembers, as before.
 */
export function tabFor(
  thread: { id: number; core: boolean } | null,
  chosen: Readonly<Record<number, PanelTab>>,
  plain: PanelTab,
): PanelTab {
  if (!thread?.core) return plain;
  return chosen[thread.id] ?? 'work';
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
