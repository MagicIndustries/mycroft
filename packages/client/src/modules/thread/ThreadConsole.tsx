import { addTokens, NO_TOKENS, tokenLine } from '@app/shared/agentSession/tokenUse.js';
import { nodeLoadLine } from '@app/shared/nodeLoad/nodeLoadView.js';
import { backlogLine, placesFree } from '@app/shared/thread/capacityLines.js';
import {
  holdPlace,
  isAtBottom,
  type ReadingPlace,
  readingPlace,
  scrollToEnd,
  scrollWithin,
} from '../../ui/scrollFollow.js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { howWords, THREAD_GROUPING } from '@app/shared/thread/headline.js';
import { pagesIn } from '@app/shared/thread/paths.js';
import { originWords, startedByWords } from '@app/shared/agentSession/purpose.js';
import { BriefPanel } from './BriefPanel.js';
import {
  CORE_TABS,
  type CoreTabChoice,
  coreAsksFor,
  coreCardWord,
  coreStatus,
  coreTabsByThread,
  coreTabsFrom,
  PLAIN_TABS,
  type PanelTab,
  piecesUnderWay,
  tabFor,
  tabLabel,
  underWayWords,
  withCoreTab,
} from './coreRecord.js';
import { PlanPanel } from './PlanPanel.js';
import { PurposeMark } from './PurposeMark.js';
import { QuestionCard } from './QuestionCard.js';
import { NeedsDock, shownOf, typeable } from './NeedsDock.js';
import { NeedsList, useNeedActs } from './NeedsList.js';
import { choicesOf, stepKey } from './needsChoices.js';
import { pullRequestsIn } from '@app/shared/gitLinks.js';
import { BranchLink, CommitLink, LinkedText } from '../../ui/GitLinks.js';
import { Markdown, type TextMode } from '../../ui/Markdown.js';
import { useFinished } from './finished.js';
import {
  MediaStrip,
  OutputLink,
  OutputMark,
  ResultsPanel,
  picturesIn,
  useOpenFile,
} from './Results.js';
import { PathOpenerProvider } from '../../ui/pathOpener.js';
import { ThreadMap } from './ThreadMap.js';
import { coreQuery, WorkList } from './WorkList.js';
import { noteTyped, readTyped } from './typed.js';
import { quotaLine } from '@app/shared/quotaReading/accountQuota.js';
import { THREAD_DEPTH } from '@app/shared/thread/threadConsole.js';
import type {
  NeedsYouItem,
  ThreadCard,
  ThreadDepth,
  TreeNode,
  ThreadSaid,
  ThreadTranscript,
  TranscriptItem,
} from '@app/shared/thread/threadConsole.js';
import { threadCapabilities as caps } from '@app/shared/thread/thread.capabilities.js';
import { TextareaField } from '../../form/TextareaField.js';
import { cn } from '../../lib/utils.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { elapsed, useNow } from '../agentSession/sessionDisplay.js';
import { useCan } from '../auth/Guarded.js';
import {
  operationLine,
  MAX_PANES,
  STATE_LABEL,
  conditionOf,
  SUGGEST_PAUSE_MS,
  type ListGroup,
  arrangePins,
  drawn,
  linesShown,
  stepRail,
  type RailItem,
  caretAtEdge,
  completeName,
  handle,
  inList,
  listThreads,
  step,
  targetOf,
  worthChecking,
  type ListedThread,
  SYSTEM,
  latestPictures,
  pictureKey,
  mailInLine,
  chainOf,
  waitingBelow,
  statusOf,
  type StatusTone,
  threadsBelow,
} from './consoleModel.js';
import {
  KEPT as CONFLICT_KEPT,
  RULED_BY,
  STATE as CONFLICT_STATE,
} from '../mergeConflict/words.js';
import { decisionApi } from '../decision/decision.api.js';
import { REVIEW, SCOPE, WIDER } from '../decision/review.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { threadApi } from './thread.api.js';

// The console: every thread on the left, what was said in the middle, and one
// prompt line at the bottom that is always where the operator is typing.
//
// With one thread selected the prompt and its history belong to that thread.
// With none, or several, it is the general line to Mycroft: a plain line starts
// a new thread, and @name sends to one without leaving the keyboard. Nothing
// here is kept in the page: threads, history and state are the server's, the
// selection is in the address, and an unsent line is kept per thread in this
// browser so a reload loses nothing.

const KEY = ['threads'] as const;
const KEYS = [[...KEY]];
const EVENTS = ['agentSession.changed', 'thread.changed'];

const draftKey = (target: number | null) => `mycroft.console.draft.${target ?? 'general'}`;
function readDraft(target: number | null): string {
  try {
    return localStorage.getItem(draftKey(target)) ?? '';
  } catch {
    return '';
  }
}
function writeDraft(target: number | null, text: string): void {
  try {
    if (text === '') localStorage.removeItem(draftKey(target));
    else localStorage.setItem(draftKey(target), text);
  } catch {
    // An unsent line that cannot be kept is still in the box.
  }
}
// Where the caret sat in that line, so a reload (or the dev server replacing
// the page) puts it back where it was rather than at the end. Per tab.
const caretKey = (target: number | null) => `mycroft.console.caret.${target ?? 'general'}`;
function readCaret(target: number | null): [number, number] | null {
  try {
    const kept = sessionStorage.getItem(caretKey(target))?.split(',').map(Number);
    return kept?.length === 2 && kept.every(Number.isInteger) ? [kept[0]!, kept[1]!] : null;
  } catch {
    return null;
  }
}
function writeCaret(target: number | null, start: number, end: number): void {
  try {
    sessionStorage.setItem(caretKey(target), `${start},${end}`);
  } catch {
    // The caret is still where it is for this visit.
  }
}
// The prompt grows with what is typed, wrapped lines included, up to this
// many lines; past it the box scrolls.
const PROMPT_MAX_LINES = 4;
function fitPrompt(area: HTMLTextAreaElement): void {
  const style = getComputedStyle(area);
  const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5;
  const edges =
    Number.parseFloat(style.paddingTop) +
    Number.parseFloat(style.paddingBottom) +
    Number.parseFloat(style.borderTopWidth) +
    Number.parseFloat(style.borderBottomWidth);
  area.style.height = 'auto';
  const wanted =
    area.scrollHeight +
    Number.parseFloat(style.borderTopWidth) +
    Number.parseFloat(style.borderBottomWidth);
  const most = line * PROMPT_MAX_LINES + edges;
  area.style.height = `${Math.min(wanted, most)}px`;
  area.style.overflowY = wanted > most + 1 ? 'auto' : 'hidden';
}

// How a thread that split out of another is marked: one its parent waits on,
// and one its parent only gave rise to.
export const SPLIT_MARK = {
  blocking: { shape: '↳', tone: 'text-primary', says: 'its parent waits on it' },
  aside: { shape: '⤷', tone: 'text-muted-foreground', says: 'an aside from its parent' },
} as const;

export const GLYPH: Record<ThreadCard['state'], { shape: string; tone: string }> = {
  needs_you: { shape: '!', tone: 'text-warning' },
  stuck: { shape: '⚠', tone: 'text-destructive' },
  running: { shape: '●', tone: 'text-success' },
  waiting: { shape: '◔', tone: 'text-primary' },
  idle: { shape: '○', tone: 'text-muted-foreground' },
  unstarted: { shape: '·', tone: 'text-muted-foreground' },
  stale: { shape: '◌', tone: 'text-muted-foreground' },
  done: { shape: '✓', tone: 'text-muted-foreground' },
};

/**
 * The one switch for Mycroft's own threads, used wherever threads are listed.
 * They are hidden unless it is on; the choice is one of the person's settings,
 * so it is the same on every screen and device.
 */
export function OwnToggle({
  show,
  onChange,
}: {
  show: boolean;
  onChange: (show: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={show}
      onClick={() => onChange(!show)}
      className={cn('hover:underline', show ? 'text-primary' : 'text-muted-foreground')}
      title="Show or hide Mycroft's own threads among yours, and what it did in the background in each thread's lines. They always stay in System at the foot of the list."
    >
      {show ? '◉' : '○'} Mycroft's threads
    </button>
  );
}

const DEPTH_LABEL: Record<ThreadDepth, string> = {
  threads: 'threads',
  sessions: 'sessions',
  agents: 'sub-agents',
  commands: 'commands',
};

/**
 * How far down threads are opened up, used wherever threads are listed: each
 * step shows everything the one before it does, and one level more.
 */
export function DepthControl({
  depth,
  onChange,
}: {
  depth: ThreadDepth;
  onChange: (depth: ThreadDepth) => void;
}) {
  return (
    <span title="How far down threads are opened up" className="flex gap-1">
      <span className="text-muted-foreground">show:</span>
      {THREAD_DEPTH.map((level) => (
        <button
          key={level}
          type="button"
          aria-pressed={depth === level}
          onClick={() => onChange(level)}
          className={cn(
            'hover:underline',
            depth === level ? 'text-primary' : 'text-muted-foreground',
          )}
        >
          {THREAD_DEPTH.indexOf(level) > 0 ? '› ' : ''}
          {DEPTH_LABEL[level]}
        </button>
      ))}
    </span>
  );
}

/** How a thing below a thread is marked in a list: a session, a sub-agent, a thing Mycroft did, a tool call. */
export function subMark(node: TreeNode): { shape: string; tone: string; says: string } {
  const live = node.state === 'working' || node.state === 'running';
  const failed = node.state === 'failed';
  const shape =
    node.kind === 'session'
      ? '▪'
      : node.kind === 'agent'
        ? '▫'
        : node.kind === 'action'
          ? '◆'
          : '›';
  const what =
    node.kind === 'session'
      ? 'session'
      : node.kind === 'agent'
        ? 'sub-agent'
        : node.kind === 'action'
          ? 'done by Mycroft'
          : 'command';
  return {
    shape,
    tone: failed ? 'text-warning' : live ? 'text-success' : 'text-muted-foreground',
    says: `${what}, ${node.state}`,
  };
}

/** What a thread runs on and where, in a line: model, effort, node, project, as far as each is known. */
export function runsOn(thread: ThreadCard): string {
  const worker = thread.workers.find((w) => w.state !== 'ended') ?? thread.workers[0];
  return [
    worker?.model ?? (thread.model ? `${thread.model} (next)` : null),
    worker?.effort,
    worker?.node,
    thread.project,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The HTTP status a failed read came back with, when it says. */
const httpStatus = (error: unknown): number | undefined =>
  (error as { status?: number } | null)?.status;

const HELP: [string, string][] = [
  ['text', 'a prompt: for the thread in focus, or a new thread'],
  ['/new text', 'a new thread, even with one in focus'],
  ['/note text', 'filed; nothing is started'],
  ['/later text', 'queued; /go sends it on'],
  ['/interrupt text', 'stop what its session is doing and start it on this'],
  ['/stop  (or "stop", "wait")', 'stop the thread and all under it now: sessions end, plan held'],
  ['/clear', 'end its session; the next line starts a fresh one with nothing carried over'],
  ['/delete', 'delete the thread, all under it and their history (asks first)'],
  ['@name text', 'send to a thread by a word of its title'],
  ['@name', 'focus that thread (Tab completes)'],
  ['/title text', 'rename the thread'],
  ['/title', 'Mycroft names it again from its latest prompts'],
  ['/pin  /unpin', 'keep it at the top of the list (or drag it there)'],
  ['/project name', 'say which project it works in'],
  ['/model name', 'the model its next session starts on'],
  [
    '/purpose word',
    'what it is for: research, plan, build, test, review, challenge, arbitrate, analyze, introspect, operate, coordinate',
  ],
  ['/split text', 'a new thread this one waits on'],
  ['/aside text', 'a new thread this one does not wait on'],
  ['Tab', 'take a suggested split or rename (Esc leaves it)'],
  ['/done  /reopen', 'close the thread, or open it again'],
  ['Alt ↑ ↓', 'move through the threads'],
  ['Alt N', 'everything that needs you, in one list: ↑ ↓ choose, Alt 1-9 answer, type to reply'],
  ['Alt Shift ↑ ↓', 'open another thread beside this one'],
  ['Esc', 'back to the general line'],
  ['↑ ↓', 'earlier lines typed here'],
  ['Shift Enter', 'a new line in the prompt'],
];

/**
 * Whose a thread is, where it is not the operator's own: one of Mycroft's, or
 * one an agent started (a split a session asked for, or a helper). The
 * operator's own threads carry no mark.
 */
export function whoseMark(
  thread: ThreadCard,
): { shape: string; tone: string; says: string } | null {
  if (thread.owner === 'mycroft')
    return { shape: '◆', tone: 'text-primary', says: 'a System thread: one of Mycroft’s own' };
  if (thread.kind === 'helper' || thread.origin === 'agent')
    return {
      shape: '▪',
      tone: 'text-primary',
      says: thread.originSession ? `started by ${thread.originSession}` : 'started by an agent',
    };
  return null;
}

// How long the pointer rests on a row before its panel opens. A feel of the
// interface, not a measured figure: long enough that moving down the list does
// not flash panels, short enough not to feel like waiting.
const REST_MS = 350;

/** How long ago, in as few characters as a row has room for: now, 11m, 3h, 2d. */
function briefly(since: Date | string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(since).getTime()) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

/** A colour for a heading's letter badge: the same heading always gets the same one. */
function badgeColour(label: string): string {
  let sum = 0;
  for (const char of label) sum = (sum * 31 + char.charCodeAt(0)) % 360;
  return `hsl(${sum} 55% 42%)`;
}

/** At work: a small turning ring. */
function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent align-middle"
    />
  );
}

/**
 * What a row has no room for, shown beside the list while the pointer rests on
 * the row: what the thread is, what it is doing or waiting for, what is at
 * work for it, and what sits under it. It takes no clicks, so it never gets
 * in the way of the list.
 */
function RowPanel({
  thread,
  under,
  at,
  now,
  waiting,
}: {
  thread: ThreadCard;
  under: ThreadCard[];
  at: { top: number; left: number };
  now: Date;
  /** Everything waiting on the operator, for what a core thread is asking. */
  waiting: readonly NeedsYouItem[];
}) {
  if (thread.core) return <CoreRowPanel thread={thread} at={at} waiting={waiting} />;
  const busy = thread.workers.filter((w) => w.state === 'working');
  const doing =
    thread.blocked ??
    thread.needs[0]?.detail ??
    thread.needs[0]?.reason ??
    (thread.nudge?.source === 'session' ? `Suggests a new thread: ${thread.nudge.title}` : null) ??
    (busy[0]?.command ? `› ${busy[0].command}` : null) ??
    busy[0]?.line ??
    (thread.kind === 'helper' ? thread.summary : null);
  const count = (state: ThreadCard['state']) => under.filter((t) => t.state === state).length;
  const tokens = tokenLine(thread.workers.map((w) => w.tokens).reduce(addTokens, NO_TOKENS));
  const filed = thread.headline ?? thread.project;
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-30 w-80 rounded-md border bg-card p-3 text-xs shadow-lg"
      // Kept on screen when the row is near the bottom.
      style={{ left: at.left, top: Math.max(8, Math.min(at.top, window.innerHeight - 280)) }}
    >
      <p className="font-medium">{thread.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
        <span className={GLYPH[thread.state].tone}>{STATE_LABEL[thread.state]}</span>
        <PurposeMark purpose={thread.purpose} />
        {filed ? <span>{filed}</span> : null}
        <span>active {elapsed(thread.activeAt, now)} ago</span>
      </p>
      {doing ? <p className="mt-2 line-clamp-4 whitespace-pre-wrap">{doing}</p> : null}
      {thread.workers.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Sessions</p>
          {thread.workers.slice(-3).map((worker) => (
            <p key={worker.session_id} className="truncate">
              <span
                className={worker.state === 'working' ? 'text-success' : 'text-muted-foreground'}
              >
                {worker.state}
              </span>{' '}
              · {[worker.model, worker.effort, worker.node].filter(Boolean).join(' · ')}
            </p>
          ))}
          {tokens ? <p className="text-muted-foreground">{tokens}</p> : null}
        </div>
      ) : null}
      {under.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Under it · {under.length}
          </p>
          <p>
            {[
              count('needs_you') > 0 ? `${count('needs_you')} need you` : null,
              count('running') > 0 ? `${count('running')} working` : null,
              count('waiting') > 0 ? `${count('waiting')} waiting for room` : null,
              count('idle') + count('stale') > 0 ? `${count('idle') + count('stale')} idle` : null,
              count('done') > 0 ? `${count('done')} done` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {under
            .filter((t) => t.state === 'needs_you' || t.state === 'running')
            .slice(0, 4)
            .map((t) => (
              <p key={t.id} className="truncate text-muted-foreground">
                <span className={GLYPH[t.state].tone}>{GLYPH[t.state].shape}</span> {t.title}
              </p>
            ))}
        </div>
      ) : null}
      {thread.queued > 0 ? (
        <p className="mt-2 text-muted-foreground">{thread.queued} queued with /later</p>
      ) : null}
    </div>
  );
}

/**
 * How a thread Mycroft's core speaks for stands, in the one sentence its
 * header and its card in the list both say (coreStatus). Its work items are
 * the ones the work list reads, under the same key, so they are fetched once.
 */
function CoreStatusLine({
  thread,
  asks,
  className,
}: {
  thread: ThreadCard;
  /** How many things are shown waiting on the operator here, where that is known. */
  asks?: number;
  className?: string;
}) {
  const answer = threadApi.core.useQuery(coreQuery(KEY, thread.id));
  const items = answer.data?.status === 200 ? answer.data.body.items : null;
  const status = coreStatus(thread.coreState, items, {
    ...(asks === undefined ? {} : { asks }),
    closed: thread.state === 'done',
  });
  return (
    <span className={className}>
      <span className={status.tone}>
        <span aria-hidden="true">{status.mark}</span> {status.head}
      </span>
      {status.detail ? <span className="text-foreground/90">: {status.detail}</span> : null}
    </span>
  );
}

/** What a core thread is filed under, when it is filed under anything. */
function coreProject(thread: ThreadCard): string | null {
  const filed = thread.links.filter((l) => l.kind !== 'repo');
  return filed.length > 0
    ? filed.map((l) => l.name).join(', ')
    : (thread.headline ?? thread.project ?? null);
}

/**
 * The hover card of a thread Mycroft's core speaks for: its title, how it
 * stands, and what it asks. Nothing about what is at work for it.
 */
function CoreRowPanel({
  thread,
  at,
  waiting,
}: {
  thread: ThreadCard;
  at: { top: number; left: number };
  waiting: readonly NeedsYouItem[];
}) {
  const project = coreProject(thread);
  // What Mycroft is asking here, whole and in its own words, with the choices.
  const asks = coreAsksFor(waiting, thread.id);
  return (
    <div
      role="tooltip"
      className={cn(
        'pointer-events-none fixed z-30 max-h-[80vh] overflow-hidden rounded-md border bg-card p-3 text-xs shadow-lg',
        // The whole ask is shown, so the panel is wider when there is one.
        asks.length > 0 ? 'w-[28rem]' : 'w-80',
      )}
      style={{
        left: at.left,
        top: Math.max(8, Math.min(at.top, window.innerHeight - (asks.length > 0 ? 420 : 280))),
      }}
    >
      <p className="font-medium">{thread.title}</p>
      <p className="mt-0.5">
        <CoreStatusLine thread={thread} {...(asks.length > 0 ? { asks: asks.length } : {})} />
      </p>
      {project ? <p className="mt-0.5 text-[11px] text-muted-foreground">{project}</p> : null}
      {asks.map((ask) => (
        <div key={ask.question} className="mt-2 border-l-2 border-warning pl-2">
          <p className="text-[11px] uppercase tracking-wide text-warning">Mycroft asks</p>
          <p className="whitespace-pre-wrap">{ask.question}</p>
          {ask.choices.length > 0 ? (
            <ol className="mt-1 list-decimal pl-4 text-muted-foreground">
              {ask.choices.map((choice) => (
                <li key={choice}>{choice}</li>
              ))}
            </ol>
          ) : null}
        </div>
      ))}
      {asks.length === 0 && thread.blocked ? (
        <p className="mt-2 line-clamp-4 whitespace-pre-wrap">{thread.blocked}</p>
      ) : null}
    </div>
  );
}

/**
 * Under the title of a thread Mycroft's core speaks for: how it stands, in one
 * sentence, and its project when it has one. The operator talks to Mycroft
 * alone here, so nothing is said of sessions, models or machines; those are
 * in the Stats tab.
 */
function CoreHeader({ thread, asks }: { thread: ThreadCard; asks: number }) {
  const project = coreProject(thread);
  return (
    <p role="status" className="mt-1 flex flex-wrap items-baseline gap-x-3 text-sm">
      <CoreStatusLine thread={thread} asks={asks} className="min-w-0 font-medium" />
      {project ? <span className="text-xs text-muted-foreground">{project}</span> : null}
    </p>
  );
}

// How far a row in the thread list sits in. Each primary thread is a card of
// its own under its project's heading (the operator's ask, 2026-12-23), so a
// primary thread's row sits at the card's edge and each level below steps in.
const RAIL_TOP_INDENT_REM = 0.5;
const RAIL_STEP_REM = 0.875;
const railIndent = (depth: number) =>
  `${RAIL_TOP_INDENT_REM + Math.min(depth, 4) * RAIL_STEP_REM}rem`;

/** A heading's rows cut into cards: each primary thread with what is listed under it. */
function threadCards(rows: RailItem[]): RailItem[][] {
  const out: RailItem[][] = [];
  for (const item of rows) {
    const top = item.kind === 'row' && item.row.depth === 0;
    const last = out[out.length - 1];
    if (top || !last) out.push([item]);
    else last.push(item);
  }
  return out;
}

/** One heading in the thread list, with what is pressing under it. */
interface HeadingCard {
  group: ListGroup;
  label: string;
  /** What the heading sits under, shown before it. */
  within: string | null;
  rows: RailItem[];
  needs: number;
  running: number;
  /** Its threads, counting the ones folded away. */
  count: number;
}

/** The list cut at each heading: one card for each, with what is pressing inside it. */
function headingCards(items: RailItem[]): HeadingCard[] {
  const cards: HeadingCard[] = [];
  for (const item of items) {
    const { group, label } = item.kind === 'row' ? item.row : item;
    let card = cards[cards.length - 1];
    if (!card || card.group !== group) {
      card = { group, label, within: null, rows: [], needs: 0, running: 0, count: 0 };
      cards.push(card);
    }
    if (item.kind === 'row' && item.row.within) card.within = item.row.within;
    card.rows.push(item);
    // What a fold hides is counted by the fold; opened, its threads are rows
    // and are counted as those.
    if (item.kind === 'fold') card.count += item.of === 'threads' && item.open ? 0 : item.count;
    else card.count += 1;
    if (item.kind !== 'row') continue;
    if (item.row.thread.state === 'needs_you') card.needs += 1;
    if (item.row.thread.state === 'running') card.running += 1;
  }
  return cards;
}

/**
 * The System section closed: one panel pinned to the foot of the thread list,
 * the list scrolling behind it, saying in a line what Mycroft's own threads
 * are doing. A click opens the section out into the list.
 */
function SystemPanel({ card, now, onOpen }: { card: HeadingCard; now: Date; onOpen: () => void }) {
  const rows = card.rows.flatMap((item) => (item.kind === 'row' ? [item.row.thread] : []));
  const latest = rows.reduce<ThreadCard | null>(
    (best, t) => (!best || new Date(t.activeAt) > new Date(best.activeAt) ? t : best),
    null,
  );
  return (
    <div className="sticky bottom-0 z-10 mt-auto border-t-2 border-primary/30 bg-card p-1.5">
      <button
        type="button"
        aria-expanded={false}
        onClick={onOpen}
        title="Open System out into the list"
        className="flex w-full items-center gap-2 rounded-md border bg-muted/40 px-2 py-1.5 text-left hover:bg-accent/50"
      >
        <span
          aria-hidden="true"
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground"
        >
          S
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">System</span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {card.count} thread{card.count === 1 ? '' : 's'}
            {latest
              ? ` · ${((ago) => (ago === 'now' ? 'active now' : `last active ${ago} ago`))(briefly(latest.activeAt, now))}`
              : ''}
          </span>
        </span>
        {card.needs > 0 ? (
          <span className="shrink-0 rounded bg-warning/20 px-1.5 text-[11px] font-semibold text-warning">
            {card.needs} need{card.needs === 1 ? 's' : ''} you
          </span>
        ) : null}
        {card.running > 0 ? (
          <span className="flex shrink-0 items-center gap-1 text-[11px] text-success">
            <Spinner /> {card.running}
            <span className="sr-only"> running</span>
          </span>
        ) : null}
        <span aria-hidden="true" className="shrink-0 text-muted-foreground">
          ▴
        </span>
      </button>
    </div>
  );
}

function Rail({
  items,
  selection,
  finished,
  waiting,
  now,
  onPick,
  onArrange,
  onFold,
  openGroups,
  onGroup,
  all,
  system,
}: {
  /** The list as drawn: threads, and each thread's finished helpers folded into one row. */
  items: RailItem[];
  /**
   * Mycroft's own threads, drawn as the System section at the foot of the
   * column: a panel with counts pinned to the bottom while closed, the list
   * scrolling behind it; opened, a part of the list like any project.
   */
  system: {
    items: RailItem[];
    all: ListedThread[];
    open: boolean;
    onOpen: (open: boolean) => void;
  };
  /** Show everything under this primary thread, or only what matters now. */
  onFold: (parent: number) => void;
  /** The headings shown in full. */
  openGroups: ReadonlySet<string>;
  /** Show every thread under this heading, or only what matters now. */
  onGroup: (group: string) => void;
  /** Every thread, shown or folded, for what the panel says is under one. */
  all: ListedThread[];
  /** The threads whose work stopped while the operator was looking elsewhere. */
  finished: ReadonlyMap<number, string>;
  /** Everything waiting on the operator: a core thread's row panel shows what it asks, in full. */
  waiting: readonly NeedsYouItem[];
  /** The new pinned list after a drag or a pin button; absent when the operator may not change it. */
  onArrange?: (pinned: number[]) => void;
  selection: number[];
  now: Date;
  onPick: (id: number, add: boolean) => void;
}) {
  const threads = items.flatMap((item) => (item.kind === 'row' ? [item.row] : []));
  const pinned = threads
    .filter((r) => r.group === 'pinned' && r.depth === 0)
    .map((r) => r.thread.id);
  // The row the pointer rests on: after a moment a panel beside the list says
  // more about it than a row has room for.
  const [looked, setLooked] = useState<{
    thread: ThreadCard;
    under: ThreadCard[];
    at: { top: number; left: number };
  } | null>(null);
  const resting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const look = (id: number | null, row: HTMLElement | null) => {
    if (resting.current) clearTimeout(resting.current);
    resting.current = null;
    if (id === null || row === null) {
      setLooked(null);
      return;
    }
    const box = row.getBoundingClientRect();
    resting.current = setTimeout(() => {
      const among = all.some((r) => r.thread.id === id) ? all : system.all;
      const index = among.findIndex((r) => r.thread.id === id);
      const self = among[index];
      if (!self) return;
      // Everything listed under it, to any depth.
      const under: ThreadCard[] = [];
      for (let k = index + 1; k < among.length && (among[k]?.depth ?? 0) > self.depth; k++) {
        const below = among[k];
        if (below) under.push(below.thread);
      }
      setLooked({ thread: self.thread, under, at: { top: box.top, left: box.right + 8 } });
    }, REST_MS);
  };
  useEffect(
    () => () => {
      if (resting.current) clearTimeout(resting.current);
    },
    [],
  );
  // The thread being dragged, and the row or strip it is over.
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | 'pin' | null>(null);
  const drop = (to: Parameters<typeof arrangePins>[2]) => {
    if (dragged !== null) onArrange?.(arrangePins(pinned, dragged, to));
    setDragged(null);
    setOver(null);
  };
  const target = (key: number | 'pin', to: Parameters<typeof arrangePins>[2]) =>
    dragged === null
      ? {}
      : {
          onDragOver: (event: React.DragEvent) => {
            event.preventDefault();
            setOver(key);
          },
          onDrop: (event: React.DragEvent) => {
            event.preventDefault();
            drop(to);
          },
        };
  const cards = headingCards(items);
  const systemCard = headingCards(system.items)[0] ?? null;
  const drawCard = (card: HeadingCard, onClose?: () => void) => {
    const groupOpen = openGroups.has(card.group);
    return (
      <section key={card.group} aria-label={card.label} className="mt-2 px-1.5">
        <header className="flex items-center gap-2 px-1 py-1">
          <span
            aria-hidden="true"
            className={cn(
              'flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] font-bold',
              // Mycroft's own heading is in Mycroft's own colour, the one its words are in.
              card.label === SYSTEM ? 'bg-primary text-primary-foreground' : 'text-white',
            )}
            style={card.label === SYSTEM ? undefined : { backgroundColor: badgeColour(card.label) }}
          >
            {card.label.trim().charAt(0).toUpperCase()}
          </span>
          {/* Project headings are grey, so the threads under them read first (the operator, 2026-12-28). */}
          <h3 className="min-w-0 flex-1 truncate font-medium text-muted-foreground">
            {card.within ? (
              <span className="font-normal text-muted-foreground">{card.within} › </span>
            ) : null}
            {card.label}
          </h3>
          {card.needs > 0 ? (
            <span className="shrink-0 rounded bg-warning/20 px-1.5 text-[11px] font-semibold text-warning">
              {card.needs} need{card.needs === 1 ? 's' : ''} you
            </span>
          ) : null}
          {card.running > 0 ? (
            <span className="flex shrink-0 items-center gap-1 text-[11px] text-success">
              <Spinner /> {card.running}
              <span className="sr-only"> running</span>
            </span>
          ) : null}
          <span className="shrink-0 text-[11px] text-muted-foreground">{card.count}</span>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              title="Put System back at the foot of the column"
              className="shrink-0 rounded px-1 text-[11px] text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            >
              minimise
            </button>
          ) : null}
          <button
            type="button"
            aria-expanded={groupOpen}
            onClick={() => onGroup(card.group)}
            title={
              groupOpen
                ? 'Show only what matters now under each thread here'
                : 'Show every thread under this heading'
            }
            className="shrink-0 px-0.5 text-muted-foreground hover:text-foreground"
          >
            <span aria-hidden="true">{groupOpen ? '▾' : '▸'}</span>
            <span className="sr-only">{groupOpen ? 'Show less' : 'Show all'}</span>
          </button>
        </header>
        <ul className="space-y-1.5">
          {threadCards(card.rows).map((stack) => {
            const head = stack[0];
            const key =
              head?.kind === 'row' ? `card-${head.row.thread.id}` : `card-fold-${head?.parent}`;
            const headPicked = head?.kind === 'row' && selection.includes(head.row.thread.id);
            return (
              <li
                key={key}
                className={cn(
                  'rounded-md border bg-background/60 p-0.5',
                  headPicked ? 'border-primary/60' : 'border-border',
                )}
              >
                <ul>
                  {stack.map((item) => {
                    if (item.kind === 'fold') {
                      const what =
                        item.of === 'threads'
                          ? item.open
                            ? 'show less'
                            : `${item.count} more${item.running ? ` · ${item.running} working` : ''}`
                          : `${item.count} finished helper${item.count === 1 ? '' : 's'}`;
                      return (
                        <li key={`fold-${item.parent}`}>
                          <button
                            type="button"
                            aria-expanded={item.open}
                            onClick={() => onFold(item.parent)}
                            title={
                              item.open
                                ? 'Show only what matters now under this thread'
                                : 'Show every thread under this one'
                            }
                            className="flex w-full items-center gap-1.5 rounded py-0.5 pr-2 text-left text-[11px] text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                            style={{ paddingLeft: railIndent(item.depth) }}
                          >
                            <span aria-hidden="true" className="text-border">
                              └
                            </span>
                            <span aria-hidden="true">{item.open ? '▾' : '▸'}</span> {what}
                          </button>
                        </li>
                      );
                    }
                    const { thread, depth, group } = item.row;
                    const isPinned = thread.pinOrder != null;
                    // A thread listed under another moves with it, so only the top of a tree is dragged.
                    const movable = onArrange !== undefined && depth === 0;
                    const mark = depth > 0 && thread.relation ? SPLIT_MARK[thread.relation] : null;
                    const picked = selection.includes(thread.id);
                    const needs = thread.state === 'needs_you';
                    // A question from a thread under this one shows here too.
                    const below = needs
                      ? []
                      : waitingBelow(
                          all.map((r) => r.thread),
                          thread.id,
                        );
                    const working = thread.state === 'running';
                    const whose = whoseMark(thread);
                    // A thread Mycroft's core speaks for says how its work stands, in a word.
                    const coreWord = thread.core ? coreCardWord(thread.coreState) : null;
                    return (
                      <li
                        key={thread.id}
                        className="group/row relative"
                        onMouseEnter={(event) => look(thread.id, event.currentTarget)}
                        onMouseLeave={() => look(null, null)}
                        {...(depth === 0
                          ? target(
                              thread.id,
                              isPinned ? { pin: true, before: thread.id } : { pin: false },
                            )
                          : {})}
                      >
                        {movable ? (
                          <button
                            type="button"
                            title={
                              isPinned ? 'Unpin (or type /unpin)' : 'Pin to the top (or type /pin)'
                            }
                            onClick={() =>
                              onArrange(
                                arrangePins(
                                  pinned,
                                  thread.id,
                                  isPinned ? { pin: false } : { pin: true, before: null },
                                ),
                              )
                            }
                            className="absolute right-14 top-0.5 z-10 rounded bg-card px-1.5 text-[11px] text-muted-foreground opacity-0 hover:text-primary focus:opacity-100 group-hover/row:opacity-100"
                          >
                            {isPinned ? 'unpin' : 'pin'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          draggable={movable}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', String(thread.id));
                            setDragged(thread.id);
                          }}
                          onDragEnd={() => {
                            setDragged(null);
                            setOver(null);
                          }}
                          aria-current={picked}
                          onClick={(event) => onPick(thread.id, event.metaKey || event.ctrlKey)}
                          className={cn(
                            'flex w-full items-center gap-1.5 rounded pr-2 text-left hover:bg-accent/50',
                            // The thread at the head of a card is drawn as the thing to pick:
                            // taller, tinted, and set apart from what was split out of it.
                            depth === 0 ? 'py-1.5' : 'py-0.5',
                            // Only the picked thread is tinted as picked; a thread that needs
                            // the operator says so with its chip alone, so it is never taken
                            // for the one in focus (the operator, 2026-12-28).
                            picked ? 'bg-accent' : depth === 0 ? 'bg-secondary/70' : '',
                            over === thread.id && dragged !== thread.id
                              ? 'border-t border-t-primary'
                              : '',
                          )}
                          style={{ paddingLeft: railIndent(depth) }}
                        >
                          {depth > 0 ? (
                            <span aria-hidden="true" className="shrink-0 text-border">
                              └
                            </span>
                          ) : null}
                          {mark ? (
                            <span className={cn('shrink-0', mark.tone)} title={mark.says}>
                              <span aria-hidden="true">{mark.shape}</span>
                              <span className="sr-only">{mark.says}</span>
                            </span>
                          ) : null}
                          {whose ? (
                            <span className={cn('shrink-0', whose.tone)} title={whose.says}>
                              <span aria-hidden="true">{whose.shape}</span>
                              <span className="sr-only">{whose.says}</span>
                            </span>
                          ) : null}
                          {/* A core thread's row is its title and how it stands, nothing else. */}
                          {thread.core ? null : (
                            <PurposeMark
                              purpose={thread.purpose}
                              word={false}
                              className="shrink-0 text-[11px]"
                            />
                          )}
                          {isPinned && group !== 'pinned' ? (
                            <span
                              className="shrink-0 text-primary"
                              title="Pinned: it keeps its project at the top"
                            >
                              <span aria-hidden="true">⊤</span>
                              <span className="sr-only">pinned</span>
                            </span>
                          ) : null}
                          <span
                            className={cn(
                              'min-w-0 flex-1 truncate',
                              // A thread at the head of a card is white and not bold (the operator, 2026-12-28).
                              depth === 0 ? 'text-[15px] font-normal' : 'text-[13px]',
                              thread.state === 'done'
                                ? 'text-muted-foreground'
                                : depth > 0
                                  ? 'text-foreground/80'
                                  : 'text-foreground',
                            )}
                          >
                            {thread.title}
                          </span>
                          {thread.queued > 0 ? (
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                              {thread.queued} queued
                            </span>
                          ) : null}
                          {thread.mail
                            ? ((said) => (
                                <span
                                  className={cn(
                                    'shrink-0 text-[11px]',
                                    mailInLine(thread) ? 'text-muted-foreground' : 'text-warning',
                                  )}
                                  title={said}
                                >
                                  <span aria-hidden="true">✉{thread.mail.count}</span>
                                  <span className="sr-only">{said}</span>
                                </span>
                              ))(
                                mailInLine(thread)
                                  ? `${thread.mail.count === 1 ? 'Your message goes' : `${thread.mail.count} messages go`} in when its current turn ends`
                                  : `${thread.mail.count} ${thread.mail.count === 1 ? 'message' : 'messages'} waiting to reach its session`,
                              )
                            : null}
                          {coreWord ? (
                            <span
                              className={cn(
                                'shrink-0 text-[11px]',
                                coreWord.tone,
                                thread.coreState === 'needs_you' &&
                                  'rounded bg-warning/20 px-1.5 font-semibold',
                              )}
                            >
                              {coreWord.word}
                            </span>
                          ) : needs ? (
                            <span className="shrink-0 rounded bg-warning/20 px-1.5 text-[11px] font-semibold text-warning">
                              Needs you
                            </span>
                          ) : below.length > 0 ? (
                            <span
                              className="shrink-0 rounded bg-warning/20 px-1.5 text-[11px] font-semibold text-warning"
                              title={`Waiting on you under this thread: ${below
                                .map(
                                  (id) =>
                                    all.find((r) => r.thread.id === id)?.thread.title ?? `#${id}`,
                                )
                                .join(', ')}. Open this thread to answer.`}
                            >
                              ↳ {below.length > 1 ? `${below.length} need you` : 'needs you'}
                            </span>
                          ) : thread.core ? null : (
                            <span
                              className="shrink-0 text-[11px] text-muted-foreground"
                              title="Since it was last active"
                            >
                              {briefly(thread.activeAt, now)}
                            </span>
                          )}
                          {finished.has(thread.id) ? (
                            <span
                              className="shrink-0 text-success"
                              title="Its work stopped while you were elsewhere"
                            >
                              <span aria-hidden="true">✓</span>
                              <span className="sr-only">finished, not yet looked at</span>
                            </span>
                          ) : working ? (
                            <span
                              className="shrink-0 text-success"
                              title={STATE_LABEL[thread.state]}
                            >
                              <Spinner />
                              <span className="sr-only">{STATE_LABEL[thread.state]}</span>
                            </span>
                          ) : needs ? null : (
                            <span
                              className={cn('shrink-0', GLYPH[thread.state].tone)}
                              title={STATE_LABEL[thread.state]}
                            >
                              <span aria-hidden="true">{GLYPH[thread.state].shape}</span>
                              <span className="sr-only">{STATE_LABEL[thread.state]}</span>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  return (
    <nav
      aria-label="Threads"
      className="hidden w-80 shrink-0 flex-col overflow-y-auto overscroll-contain border-r bg-card md:flex"
    >
      {threads.length === 0 ? (
        <p className="p-3 text-xs text-muted-foreground">
          No threads yet. Type what you want done and press Enter.
        </p>
      ) : null}
      {dragged !== null ? (
        <p
          {...target('pin', { pin: true, before: null })}
          className={cn(
            'mx-2 mt-2 rounded border border-dashed px-2 py-1.5 text-[11px] text-muted-foreground',
            over === 'pin' ? 'border-primary text-primary' : '',
          )}
        >
          Drop here to pin it, or on a pinned thread to put it before that one.
        </p>
      ) : null}
      {cards.map((card) => drawCard(card))}
      {looked ? (
        <RowPanel
          thread={looked.thread}
          under={looked.under}
          at={looked.at}
          now={now}
          waiting={waiting}
        />
      ) : null}
      <p className="px-3 py-2 text-[10px] leading-4 text-muted-foreground">
        <span className="text-primary">◆</span> System · <span className="text-primary">▪</span>{' '}
        started by an agent · no mark: yours
      </p>
      {systemCard ? (
        system.open ? (
          // Opened out: part of the list, scrolling with it, set apart by its rule and shade.
          <div className="mt-auto border-t-2 border-primary/30 bg-muted/40 pb-2">
            {drawCard(systemCard, () => system.onOpen(false))}
          </div>
        ) : (
          <SystemPanel card={systemCard} now={now} onOpen={() => system.onOpen(true)} />
        )
      ) : null}
    </nav>
  );
}

// How the operator wants background lines drawn; kept in this browser.
type BackgroundMode = 'folded' | 'shown' | 'hidden';
const BACKGROUND_KEY = 'mycroft.console.background';
const BACKGROUND_NEXT: Record<BackgroundMode, BackgroundMode> = {
  folded: 'shown',
  shown: 'hidden',
  hidden: 'folded',
};
const TEXT_MODE_KEY = 'mycroft.console.textMode';
function readTextMode(): TextMode {
  try {
    return localStorage.getItem(TEXT_MODE_KEY) === 'plain' ? 'plain' : 'markdown';
  } catch {
    return 'markdown';
  }
}
function writeTextMode(mode: TextMode): void {
  try {
    localStorage.setItem(TEXT_MODE_KEY, mode);
  } catch {
    // The choice then lasts only until the page is reloaded.
  }
}

type GeneralView = 'line' | 'map';
const GENERAL_VIEW_KEY = 'mycroft.console.generalView';
function readGeneralView(): GeneralView {
  try {
    return localStorage.getItem(GENERAL_VIEW_KEY) === 'map' ? 'map' : 'line';
  } catch {
    return 'line';
  }
}
function writeGeneralView(view: GeneralView): void {
  try {
    localStorage.setItem(GENERAL_VIEW_KEY, view);
  } catch {
    // The choice then lasts only until the page is reloaded.
  }
}

// Whether the System section is opened out into the list; kept in this browser.
const SYSTEM_OPEN_KEY = 'mycroft.console.systemOpen';
function readSystemOpen(): boolean {
  try {
    return localStorage.getItem(SYSTEM_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}
function writeSystemOpen(open: boolean): void {
  try {
    localStorage.setItem(SYSTEM_OPEN_KEY, open ? '1' : '0');
  } catch {
    // It still holds for this visit.
  }
}

function readBackground(): BackgroundMode {
  try {
    const value = localStorage.getItem(BACKGROUND_KEY);
    return value === 'shown' || value === 'hidden' ? value : 'folded';
  } catch {
    return 'folded';
  }
}

// When the operator last had a thread open, kept in this browser: it is only
// used to mark where the lines they have not seen begin.
const seenKey = (threadId: number | null) => `mycroft.console.seen.${threadId ?? 'general'}`;
function readSeen(threadId: number | null): Date | null {
  try {
    const value = localStorage.getItem(seenKey(threadId));
    return value ? new Date(value) : null;
  } catch {
    return null;
  }
}
function writeSeen(threadId: number | null): void {
  try {
    localStorage.setItem(seenKey(threadId), new Date().toISOString());
  } catch {
    // Without it the marker is simply not drawn next time.
  }
}

const clock = (at: Date) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * One line of a thread's history, drawn by who it is for. The operator's own
 * lines and what is said to them are full size, each with a bar down its left
 * edge; what was put on record is marked; everything else is small and dim.
 */
// The thread whose history is being drawn: where a file path said in it is looked for.
const ThreadIdContext = createContext<number | null>(null);

// Whether the history being drawn is of a thread Mycroft's core speaks for:
// there, whatever is said to the operator is said by Mycroft.
const CoreContext = createContext(false);

// Which pictures a line of the history draws. A picture is drawn once, at its
// last mention, so the newest version is the one seen; and not at all in a
// thread whose results go back to the thread that waits on it, since that is
// where the operator looks at them.
const PicturesContext = createContext<{ show: boolean; latest: Map<string, string> }>({
  show: true,
  latest: new Map(),
});

/** The pictures this line of the history should draw. */
function usePicturesFor(key: string): (path: string) => boolean {
  const { show, latest } = useContext(PicturesContext);
  return useCallback(
    (path: string) => show && latest.get(pictureKey(path)) === key,
    [show, latest, key],
  );
}

/** Who said something, as the thread list names a thread: what it is for, and its title. */
function Speaker({ item }: { item: TranscriptItem }) {
  const core = useContext(CoreContext);
  if (core || item.kind === 'mycroft')
    return <span className="font-semibold text-foreground">Mycroft</span>;
  if (!item.from)
    return (
      <span className="font-semibold text-foreground">
        {item.who ?? 'session'}
        {item.kind === 'report' ? ' reported' : ''}
      </span>
    );
  return (
    <>
      <PurposeMark purpose={item.from.purpose} className="mr-1" />
      <span className="font-semibold text-foreground">{item.from.title}</span>
      {item.kind === 'report' ? ' · reported back' : ''}
    </>
  );
}

/** A line's first sentence, for drawing it short. */
const firstSentence = (text: string): string => {
  const line = (text.trim().split('\n')[0] ?? '').trim();
  const end = line.search(/[.!?](\s|$)/);
  return end > 0 ? line.slice(0, end + 1) : line;
};

/** A reply that answers only Mycroft's own notice: who, and its first sentence; a click shows the rest. */
function BriefLine({
  item,
  web,
  mode,
}: {
  item: TranscriptItem;
  web: string | null;
  mode: TextMode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="mt-1.5 border-l-2 border-muted py-0.5 pl-3 pr-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        title={open ? 'Show less' : 'Show all of it'}
        className="flex w-full items-baseline gap-2 text-left text-muted-foreground hover:text-foreground"
      >
        <span className="min-w-0 flex-1 truncate">
          <Speaker item={item} />
          <span> · {firstSentence(item.text)}</span>
        </span>
        <span className="shrink-0 text-[11px]">{clock(item.at)}</span>
      </button>
      {open ? <Markdown text={item.text} web={web} mode={mode} className="mt-1" /> : null}
    </li>
  );
}

function Line({
  item,
  general,
  web = null,
  mode = 'markdown',
}: {
  item: TranscriptItem;
  general: boolean;
  web?: string | null;
  /** Whether prompts and replies are drawn as rendered markdown or as typed. */
  mode?: TextMode;
}) {
  const threadId = useContext(ThreadIdContext);
  const pictures = usePicturesFor(item.key);
  const core = useContext(CoreContext);
  const time = clock(item.at);
  if (item.question) return <QuestionCard item={item} time={time} core={core} />;
  if (item.brief) return <BriefLine item={item} web={web} mode={mode} />;
  if (item.voice === 'you') {
    const mark = item.kind === 'note' ? '#' : item.kind === 'later' ? '~' : '›';
    const label = item.kind === 'note' ? 'note' : item.kind === 'later' ? 'queued' : null;
    return (
      <li className="mt-3 flex gap-2 border-l-2 border-primary pl-2">
        <span aria-hidden="true" className="text-primary">
          {mark}
        </span>
        <div className="min-w-0 flex-1 text-primary">
          <span className="sr-only">You: </span>
          {label ? (
            <span className="mr-2 text-[11px] uppercase text-muted-foreground">{label}</span>
          ) : null}
          <Markdown text={item.text} web={web} mode={mode} breaks />
          <MediaStrip text={item.text} threadId={threadId} only={pictures} />
          {general && item.who ? (
            <span className="text-[11px] text-muted-foreground">→ {item.who}</span>
          ) : null}
        </div>
        <span className="shrink-0 text-[11px] text-muted-foreground">{time}</span>
      </li>
    );
  }
  if (item.voice === 'speaks') {
    const published = pagesIn(item.text);
    return (
      <li className="mt-3 border-l-2 border-foreground bg-card py-1.5 pl-3 pr-2">
        <p className="text-[11px] text-muted-foreground">
          <Speaker item={item} /> · {time}
        </p>
        <Markdown text={item.text} web={web} mode={mode} />
        {/* A page it published is something to look at, not only a link in the words. */}
        {published.length > 0 ? (
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {published.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer noopener"
                title={`${url}\nOpens in a new tab`}
                className="rounded-md border border-primary/60 bg-primary/5 px-2 py-0.5 text-xs text-primary hover:bg-primary/10"
              >
                ↗ Open the published page
              </a>
            ))}
          </p>
        ) : null}
        {/* Pictures it names are shown, not only named. */}
        <MediaStrip text={item.text} threadId={threadId} only={pictures} />
      </li>
    );
  }
  if (item.voice === 'record')
    return (
      <li className="mt-2 border-l-2 border-primary/50 py-0.5 pl-3 text-xs">
        <div className="flex gap-2">
          <span className="shrink-0 text-primary">◆ on record</span>
          <Markdown text={item.text} web={web} mode={mode} className="min-w-0 flex-1" />
          <span className="shrink-0 text-[11px] text-muted-foreground">{time}</span>
        </div>
        {item.decision ? <DecisionControls decision={item.decision} /> : null}
      </li>
    );
  const from =
    item.kind === 'sent'
      ? `to ${item.who ?? 'mycroft'}: `
      : item.kind === 'received'
        ? `from ${item.who ?? 'mycroft'}: `
        : '';
  return (
    <li className="line-clamp-2 pl-3 text-[11px] text-muted-foreground" title={item.text}>
      · {from}
      <LinkedText text={item.text} web={web} /> · {time}
    </li>
  );
}

/**
 * What the operator can do with a decision where it was made: confirm it, mark
 * it wrong, or let it apply one step wider. It says how far it applies now,
 * and how far the session that recorded it wanted.
 */
function DecisionControls({ decision }: { decision: NonNullable<TranscriptItem['decision']> }) {
  const queryClient = useQueryClient();
  const update = decisionApi.update.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...KEY] }),
  });
  const next = WIDER[decision.scope];
  const act = (label: string, body: Record<string, unknown>, tone: string) => (
    <button
      type="button"
      disabled={update.isPending}
      onClick={() => update.mutate({ params: { id: decision.id }, body })}
      className={cn('rounded border px-2 hover:bg-accent', tone)}
    >
      {label}
    </button>
  );
  const reviewed = { reviewedAt: new Date() };
  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      <span>
        applies to: <span className="text-foreground">{SCOPE[decision.scope]}</span>
        {decision.scopeAsked && decision.scopeAsked !== decision.scope
          ? ` (the session wanted ${SCOPE[decision.scopeAsked]})`
          : ''}
      </span>
      <span
        className={
          decision.review === 'wrong'
            ? 'text-warning'
            : decision.review === 'confirmed'
              ? 'text-success'
              : ''
        }
      >
        · {(REVIEW[decision.review]?.label ?? decision.review).toLowerCase()}
      </span>
      {decision.review !== 'confirmed'
        ? act('Confirm', { review: 'confirmed', ...reviewed }, 'border-success text-success')
        : null}
      {decision.review !== 'wrong'
        ? act('Wrong', { review: 'wrong', ...reviewed }, 'border-warning text-warning')
        : null}
      {next ? act(`Widen to ${SCOPE[next]}`, { scope: next }, 'border-border') : null}
      <Link to={`/decisions/${decision.id}`} className="underline">
        open
      </Link>
    </p>
  );
}

/** A run of background lines, folded into one row that opens. */
function Fold({
  items,
  general,
  web,
  mode,
}: {
  items: TranscriptItem[];
  general: boolean;
  web: string | null;
  mode: TextMode;
}) {
  const [open, setOpen] = useState(false);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return null;
  return (
    <li className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="block w-full truncate pl-3 text-left text-[11px] text-muted-foreground hover:text-foreground"
      >
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> {items.length} background lines ·{' '}
        {clock(first.at)}
        {clock(first.at) === clock(last.at) ? '' : `–${clock(last.at)}`}
        {open ? '' : ` · last: ${last.text}`}
      </button>
      {open ? (
        <ol className="border-l border-border">
          {items.map((item) => (
            <Line key={item.key} item={item} general={general} web={web} mode={mode} />
          ))}
        </ol>
      ) : null}
    </li>
  );
}

/**
 * What a thread is waiting on the operator for, pinned above the prompt line
 * so it is never scrolled away. `attend` changes when the operator came here
 * from an alert or the needs-you strip: the block then draws the eye.
 */
/**
 * Who is doing what, at a glance, under a thread's title: what the work is,
 * the model and the machine it runs on, what it is filed under, the repos it
 * touches. Each is a labelled chip, so the eye finds the same fact in the same
 * place in every thread.
 */
function HeaderFacts({ thread, now }: { thread: ThreadCard; now: Date }) {
  const worker = thread.workers.find((w) => w.state !== 'ended') ?? thread.workers.at(-1);
  const filed = thread.links.filter((l) => l.kind !== 'repo');
  const repos = thread.links.filter((l) => l.kind === 'repo');
  const whose = whoseMark(thread);
  const fact = (label: string, value: React.ReactNode, title?: string) => (
    <span
      className="inline-flex max-w-full items-baseline gap-1 rounded border border-border/70 bg-card px-1.5 py-px"
      title={title}
    >
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-foreground/90">{value}</span>
    </span>
  );
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
      {whose ? (
        <span className={whose.tone} title={whose.says}>
          <span aria-hidden="true">{whose.shape}</span>
          <span className="sr-only">{whose.says}</span>
        </span>
      ) : null}
      {thread.purpose ? fact('work', <PurposeMark purpose={thread.purpose} />) : null}
      {fact(
        'model',
        worker
          ? [worker.model, worker.effort].filter(Boolean).join(' · ') || 'not reported'
          : (thread.model ?? 'not started'),
        worker ? `The session ${worker.title}` : 'No session has been started for it yet',
      )}
      {worker?.node ? fact('node', worker.node) : null}
      {fact(
        'project',
        filed.length > 0
          ? filed.map((l) => l.name).join(', ')
          : (thread.headline ?? thread.project ?? 'none yet'),
      )}
      {repos.length > 0
        ? fact('repos', repos.map((l) => l.name).join(', '))
        : thread.project && filed.length > 0
          ? fact('repo', thread.project)
          : null}
      <span className="text-muted-foreground">
        @{handle(thread.title)} · active {elapsed(thread.activeAt, now)} ago
      </span>
    </div>
  );
}

/**
 * What is at work for the thread right now, pinned under its history: each
 * session that is working, what it runs on, and the tool call it is making.
 * It is there whenever work is going on, so a quiet history is never mistaken
 * for nothing happening.
 */
function WorkingBlock({ thread }: { thread: ThreadCard }) {
  const working = thread.workers.filter((w) => w.state === 'working');
  if (working.length === 0 && thread.state !== 'running') return null;
  return (
    <div role="status" className="border-t border-success/40 bg-card px-4 py-1.5 text-xs">
      {working.length === 0 ? (
        <p className="text-success">
          <span aria-hidden="true" className="animate-pulse">
            ●
          </span>{' '}
          {thread.kind === 'helper' ? 'This helper is at work.' : 'Starting a session for this.'}
        </p>
      ) : (
        working.map((worker) => (
          <p key={worker.session_id} className="truncate">
            <span className="text-success">
              <span aria-hidden="true" className="animate-pulse">
                ●
              </span>{' '}
              Working
            </span>{' '}
            <span className="text-muted-foreground">
              {[worker.title, worker.model, worker.effort, worker.node].filter(Boolean).join(' · ')}
            </span>
            {worker.command ? (
              <span className="text-success"> › {worker.command}</span>
            ) : (
              <span className="text-muted-foreground"> · thinking</span>
            )}
          </p>
        ))
      )}
    </div>
  );
}

function Pane({
  threadId,
  now,
  threads,
  onPick,
  attend,
  endedAt,
  background,
  onBackground,
  showOwn,
  dock,
}: {
  /** What waits on the operator here and under here, for the yellow card. */
  dock?: {
    items: NeedsYouItem[];
    shownKey: string | null;
    onShow: (key: string) => void;
    acts: ReturnType<typeof useNeedActs>;
  };
  /** When this thread's work last stopped, if it has since this page was opened. */
  endedAt?: Date | undefined;
  /** Whether what Mycroft did in the background is shown among the lines; the System switch. */
  showOwn: boolean;
  threadId: number | null;
  now: Date;
  threads: ThreadCard[];
  onPick: (id: number) => void;
  /** Changes each time the operator is sent to this thread for something that needs them. */
  attend: number;
  background: BackgroundMode;
  onBackground: (mode: BackgroundMode) => void;
}) {
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', threadId ?? 'general'],
    queryData: { query: threadId === null ? {} : { thread_id: threadId } },
    // A thread that is not there (deleted) is not asked for again and again.
    retry: (count: number, error: unknown) => httpStatus(error) !== 404 && count < 3,
  });
  const loaded =
    transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript) : null;
  // Deleted (/delete): its old history is not kept on screen.
  const gone = threadId !== null && httpStatus(transcript.error) === 404;
  // What was last read stays on screen while a later read fails or is on its
  // way (the server restarting, a dropped connection). Emptying the window
  // for a moment loses the operator's place in it.
  const lastLoaded = useRef<ThreadTranscript | null>(null);
  if (loaded) lastLoaded.current = loaded;
  if (gone) lastLoaded.current = null;
  const body = gone ? null : (loaded ?? lastLoaded.current);
  // The repo its history is about, for linking the commits and pull requests it names.
  const web = body?.thread?.repoUrl ?? null;
  // Rendered markdown or the text as typed: a choice kept in this browser.
  const [mode, setMode] = useState<TextMode>(readTextMode);
  const marker = useRef<HTMLLIElement>(null);
  const count = body?.items.length ?? 0;
  // Where the operator had read to when this pane opened. It stays put while
  // the pane is open, so lines arriving now are still below the marker.
  const [seenAt] = useState(() => readSeen(threadId));
  const first = useRef(true);
  // Whether the operator is at the bottom of what was said. It is read from
  // where they have scrolled to, so it is known before new lines arrive.
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  // Lines that arrived while they were reading further up.
  const [below, setBelow] = useState(0);
  const had = useRef(0);
  // The line at the top of the window while the operator reads further up,
  // and how far down the window it sits. Whatever then changes above or
  // around it (lines folding, a diagram or picture finishing, the bar below
  // appearing), it is put back exactly there.
  const list = useRef<HTMLOListElement>(null);
  const reading = useRef<ReadingPlace | null>(null);
  const onScroll = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    atBottom.current = isAtBottom(box.scrollHeight, box.scrollTop, box.clientHeight);
    if (atBottom.current) setBelow(0);
    reading.current = atBottom.current ? null : readingPlace(box, list.current);
  }, []);
  const settle = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    if (reading.current) holdPlace(box, reading.current);
    else if (atBottom.current && !first.current) scrollToEnd(box);
  }, []);
  // After every draw of this pane, and whenever what is in it changes size.
  useLayoutEffect(settle);
  useEffect(() => {
    const within = list.current;
    if (!within || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(settle);
    watch.observe(within);
    return () => watch.disconnect();
  });
  const toEnd = () => {
    if (scroller.current) scrollToEnd(scroller.current);
    atBottom.current = true;
    setBelow(0);
  };
  useEffect(() => {
    const box = scroller.current;
    if (count === 0 || !box) return;
    const arrived = count - had.current;
    had.current = count;
    // The first time, start at the first line not yet seen. After that the
    // newest line is followed only while the operator is already at the
    // bottom: scrolled up to read something, the window never moves under
    // them, and the lines that arrived are counted instead.
    if (first.current) {
      if (marker.current) scrollWithin(box, marker.current, 'start');
      else scrollToEnd(box);
    } else if (atBottom.current) scrollToEnd(box);
    else if (arrived > 0) setBelow((n) => n + arrived);
    // Where that left the window is noted at once, not when the browser gets
    // round to saying it scrolled: a draw in between would take the window
    // for being at the bottom.
    if (first.current) onScroll();
    first.current = false;
    writeSeen(threadId);
  }, [count, threadId, onScroll]);
  // Sent here for something that needs the operator: the latest words are it.
  useEffect(() => {
    if (attend > 0 && scroller.current) scrollToEnd(scroller.current);
  }, [attend]);

  // A file path in what was said, clicked with the command key held: opened on this machine.
  const openPath = useOpenFile(threadId);
  const thread = body?.thread ?? null;
  // A thread Mycroft's core speaks for: its header is one sentence, and the
  // yellow box at the foot is the one place that says it waits on the operator.
  const core = thread?.core === true;
  // The general line can show the map of all the work in place of what was said.
  const [view, setView] = useState<GeneralView>(readGeneralView);
  // With Mycroft's threads switched off, what it did in the background is left
  // out; what it says to the operator or puts on record still shows.
  const items = useMemo(
    () =>
      (body?.items ?? []).filter(
        (item) => showOwn || item.kind !== 'mycroft' || item.voice !== 'background',
      ),
    [body, showOwn],
  );
  const lines = useMemo(
    () =>
      // A core thread draws no background lines at all, so the setting does
      // nothing there and its control in the header is not shown.
      drawn(linesShown(items, background, core), seenAt),
    [items, background, core, seenAt],
  );
  const quiet = items.filter((item) => item.voice === 'background').length;
  const pictures = useMemo(
    () => ({
      show: !(thread?.parent_id != null && thread.relation === 'blocking'),
      latest: latestPictures(body?.items ?? [], picturesIn),
    }),
    [body, thread],
  );
  return (
    <PicturesContext.Provider value={pictures}>
      <ThreadIdContext.Provider value={threadId}>
        <PathOpenerProvider value={openPath}>
          <CoreContext.Provider value={core}>
            <section className="flex min-w-0 flex-1 flex-col border-r last:border-r-0">
              <header className="border-b px-4 py-2">
                <div className="flex items-baseline gap-3">
                  <h2 className="min-w-0 flex-1 truncate font-semibold">
                    {threadId === null ? 'Mycroft' : (thread?.title ?? '…')}
                  </h2>
                  {quiet > 0 && !core ? (
                    <button
                      type="button"
                      onClick={() => onBackground(BACKGROUND_NEXT[background])}
                      title="How background lines are drawn: folded into rows, all shown, or hidden"
                      className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
                    >
                      background: <span className="text-foreground">{background}</span>
                      {background === 'hidden' ? ` (${quiet})` : ''}
                    </button>
                  ) : null}
                  {core ? null : (
                    <button
                      type="button"
                      onClick={() => {
                        const next = mode === 'markdown' ? 'plain' : 'markdown';
                        setMode(next);
                        writeTextMode(next);
                      }}
                      title="How prompts and replies are drawn: as rendered markdown, or as plain text. One block can be switched alone from its own corner."
                      className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
                    >
                      text: <span className="text-foreground">{mode}</span>
                    </button>
                  )}
                  {thread && !core ? (
                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-px text-xs font-semibold',
                        GLYPH[thread.state].tone,
                        thread.state === 'needs_you'
                          ? 'border-warning bg-warning/10'
                          : 'border-current/40',
                      )}
                    >
                      <span aria-hidden="true">{GLYPH[thread.state].shape}</span>{' '}
                      {STATE_LABEL[thread.state]}
                    </span>
                  ) : null}
                </div>
                {threadId === null ? (
                  <p className="flex items-baseline gap-3 text-xs text-muted-foreground">
                    <span className="min-w-0 flex-1 truncate">
                      {view === 'map'
                        ? 'every thread, its sessions and their sub-agents'
                        : 'the general line'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = view === 'map' ? 'line' : 'map';
                        setView(next);
                        writeGeneralView(next);
                      }}
                      title="What is shown here when no thread is selected: what you and Mycroft have said, or a map of all the work as cards"
                      className="shrink-0 hover:text-foreground"
                    >
                      view: <span className="text-foreground">{view}</span>
                    </button>
                  </p>
                ) : thread && core ? (
                  <CoreHeader
                    thread={thread}
                    asks={dock?.items.filter((item) => item.thread_id === thread.id).length ?? 0}
                  />
                ) : thread ? (
                  <HeaderFacts thread={thread} now={now} />
                ) : (
                  <p className="text-xs"> </p>
                )}
                {thread?.parent_id != null && thread.relation ? (
                  <p className="truncate text-xs">
                    <span className={SPLIT_MARK[thread.relation].tone} aria-hidden="true">
                      {SPLIT_MARK[thread.relation].shape}
                    </span>{' '}
                    <span className="text-muted-foreground">
                      {thread.relation === 'blocking'
                        ? 'split out of, and waited on by,'
                        : 'an aside from'}
                    </span>{' '}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => thread.parent_id != null && onPick(thread.parent_id)}
                    >
                      {threads.find((t) => t.id === thread.parent_id)?.title ??
                        `thread ${thread.parent_id}`}
                    </button>
                  </p>
                ) : null}
                {/* A core thread says how it stands once, in the line above. */}
                {thread && !core ? (
                  <StatusPanel thread={thread} threads={threads} onPick={onPick} />
                ) : null}
              </header>
              <div
                ref={scroller}
                onScroll={onScroll}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3"
              >
                {threadId === null && view === 'map' ? (
                  <div className="pt-3">
                    <ThreadMap />
                  </div>
                ) : gone ? (
                  <p className="pt-3 text-xs text-muted-foreground">
                    This thread no longer exists: it was deleted.
                  </p>
                ) : transcript.isPending ? (
                  <p className="pt-3 text-xs text-muted-foreground">Loading…</p>
                ) : body === null ? (
                  <p className="pt-3 text-xs text-muted-foreground">
                    This could not be loaded. The thread may no longer exist.
                  </p>
                ) : count === 0 ? (
                  <p className="pt-3 text-xs text-muted-foreground">
                    {threadId === null
                      ? 'Nothing typed here yet. A plain line starts a new thread; /note files a thought.'
                      : 'Nothing has been said in this thread yet.'}
                  </p>
                ) : (
                  <ol ref={list}>
                    {lines.map((line) =>
                      line.kind === 'new' ? (
                        <li
                          key={line.key}
                          ref={marker}
                          className="mt-3 flex items-center gap-2 text-[11px] text-primary"
                        >
                          <span aria-hidden="true" className="h-px flex-1 bg-primary/50" />
                          new since you were last here
                          <span aria-hidden="true" className="h-px flex-1 bg-primary/50" />
                        </li>
                      ) : line.kind === 'fold' && background === 'folded' ? (
                        <Fold
                          key={line.key}
                          items={line.items}
                          general={threadId === null}
                          web={web}
                          mode={mode}
                        />
                      ) : line.kind === 'fold' ? (
                        line.items.map((item) => (
                          <Line
                            key={item.key}
                            item={item}
                            general={threadId === null}
                            web={web}
                            mode={mode}
                          />
                        ))
                      ) : (
                        <Line
                          key={line.item.key}
                          item={line.item}
                          general={threadId === null}
                          web={web}
                          mode={mode}
                        />
                      ),
                    )}
                  </ol>
                )}
              </div>
              {below > 0 ? (
                <button
                  type="button"
                  onClick={toEnd}
                  className="border-t bg-card px-4 py-1 text-left text-xs text-primary hover:underline"
                  title="You are reading further up, so the window has stayed where it is. This goes to the newest line."
                >
                  ↓ {below} new {below === 1 ? 'line' : 'lines'} below
                </button>
              ) : null}
              {/* What is at work, and when it stopped, are about sessions: not said of a core thread. */}
              {thread && !core ? <WorkingBlock thread={thread} /> : null}
              {thread && !core && endedAt && thread.state !== 'running' ? (
                <p role="status" className="border-t border-success/40 bg-card px-4 py-1.5 text-xs">
                  <span className="text-success">
                    <span aria-hidden="true">✓</span> Finished
                  </span>{' '}
                  <span className="text-muted-foreground">
                    its work stopped at{' '}
                    {endedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {thread.state === 'needs_you' ? ', and it needs you' : ''}
                  </span>
                </p>
              ) : null}
              {thread && dock && dock.items.length > 0 ? (
                <NeedsDock
                  items={dock.items}
                  threadId={thread.id}
                  shownKey={dock.shownKey}
                  onShow={dock.onShow}
                  onReply={dock.acts.reply}
                  onOpen={onPick}
                  acts={dock.acts}
                  now={now}
                  attend={attend}
                />
              ) : null}
            </section>
          </CoreContext.Provider>
        </PathOpenerProvider>
      </ThreadIdContext.Provider>
    </PicturesContext.Provider>
  );
}

/** What an item waiting on the operator asks, in a line: the question itself, not "asks you". */
function whatItAsks(item: NeedsYouItem): string {
  const text = item.question?.question ?? item.detail ?? item.reason;
  const line = (text.split('\n').find((l) => l.trim()) ?? item.reason)
    .replace(/[*`#>]/g, '')
    .trim();
  return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}

const STATUS_LOOK: Record<StatusTone, { mark: string; box: string; text: string }> = {
  you: { mark: '!', box: 'border-warning bg-warning/15', text: 'text-warning' },
  stuck: { mark: '⚠', box: 'border-destructive bg-destructive/10', text: 'text-destructive' },
  working: { mark: '●', box: 'border-primary/60 bg-primary/10', text: 'text-primary' },
  queued: { mark: '◷', box: 'border-border bg-secondary/60', text: 'text-foreground' },
  stopped: { mark: '○', box: 'border-border bg-secondary/40', text: 'text-foreground' },
  done: { mark: '✓', box: 'border-success/60 bg-success/10', text: 'text-success' },
};

/**
 * What the thread is doing, drawn large under its title, so that coming back
 * to a thread says at once whether it is done, working, waiting, waiting on
 * the operator, or stuck, and what the threads under it are doing; see statusOf.
 */
function StatusPanel({
  thread,
  threads,
  onPick,
}: {
  thread: ThreadCard;
  threads: ThreadCard[];
  onPick: (id: number) => void;
}) {
  const status = statusOf(thread, threads);
  const look = STATUS_LOOK[status.tone];
  const titleOf = (id: number) => threads.find((t) => t.id === id)?.title ?? `thread ${id}`;
  return (
    <div className={cn('mt-1.5 rounded-md border-l-4 px-3 py-2', look.box)} role="status">
      <p className={cn('flex items-baseline gap-2 text-base font-semibold', look.text)}>
        <span aria-hidden="true">{look.mark}</span>
        <span className="min-w-0 flex-1">{status.headline}</span>
        <span className="text-xs font-normal">
          <OutputLink thread={thread} />
        </span>
      </p>
      <p className="mt-0.5 text-sm text-foreground/90">{status.detail}</p>
      {status.queued ? (
        <p className="mt-1 text-sm font-semibold">
          <span aria-hidden="true">✉ </span>
          {status.queued}
        </p>
      ) : null}
      {status.below.length > 0 ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Under it:</span>
          {status.below.map((group) => (
            <span
              key={group.tone}
              className={cn(
                'inline-flex items-center gap-1 rounded border px-1.5 py-0.5',
                STATUS_LOOK[group.tone].box,
              )}
            >
              <span className={cn('font-semibold', STATUS_LOOK[group.tone].text)}>
                {STATUS_LOOK[group.tone].mark} {group.label}
              </span>
              {group.tone === 'you' || group.tone === 'working'
                ? group.ids.slice(0, 3).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onPick(id)}
                      className="max-w-48 truncate underline-offset-2 hover:underline"
                      title={`Open "${titleOf(id)}"`}
                    >
                      {titleOf(id)}
                    </button>
                  ))
                : null}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** Asks the side panel to show its Output tab. */
const SHOW_OUTPUT = 'mycroft:show-output';

const PANEL_TAB_KEY = 'mycroft.console.panelTab';
function readPanelTab(): PanelTab {
  try {
    return localStorage.getItem(PANEL_TAB_KEY) === 'output' ? 'output' : 'thread';
  } catch {
    return 'thread';
  }
}

// The tab each core thread's panel was last left on, kept in this browser so
// a reload of the page does not put every one of them back on its work list.
const CORE_TABS_KEY = 'mycroft.console.coreTabs';
function readCoreTabs(): CoreTabChoice[] {
  try {
    return coreTabsFrom(localStorage.getItem(CORE_TABS_KEY));
  } catch {
    return [];
  }
}

function Context({
  thread,
  threads,
  now,
  onPick,
}: {
  thread: ThreadCard | null;
  threads: ThreadCard[];
  now: Date;
  onPick: (id: number) => void;
}) {
  // What the thread's work has produced, read from its history: the pull
  // requests its sessions and Mycroft have named. The same request the pane
  // makes, so it is fetched once.
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', thread?.id ?? 'general'],
    queryData: { query: thread ? { thread_id: thread.id } : {} },
    enabled: thread !== null,
  });
  // Which of the panel's two tabs is showing; kept in this browser.
  const [plainTab, setTab] = useState<PanelTab>(readPanelTab);
  // A thread Mycroft's core speaks for has two more tabs, and keeps its own
  // choice of tab; that too is kept in this browser.
  const coreId = thread?.core ? thread.id : null;
  const [coreChoices, setCoreChoices] = useState<CoreTabChoice[]>(readCoreTabs);
  const coreTabs = useMemo(() => coreTabsByThread(coreChoices), [coreChoices]);
  const tab = tabFor(thread, coreTabs, plainTab);
  const showTab = useCallback(
    (next: PanelTab) => {
      if (coreId !== null) {
        const choices = withCoreTab(coreChoices, coreId, next);
        setCoreChoices(choices);
        try {
          localStorage.setItem(CORE_TABS_KEY, JSON.stringify(choices));
        } catch {
          // It still holds for this visit.
        }
        return;
      }
      setTab(next);
      try {
        localStorage.setItem(PANEL_TAB_KEY, next);
      } catch {
        // It still holds for this visit.
      }
    },
    [coreId, coreChoices],
  );
  // The condition line under a thread's title can ask for the Output tab.
  useEffect(() => {
    const show = () => showTab('output');
    window.addEventListener(SHOW_OUTPUT, show);
    return () => window.removeEventListener(SHOW_OUTPUT, show);
  }, [showTab]);
  const produced =
    thread && transcript.data?.status === 200
      ? pullRequestsIn(
          (transcript.data.body as ThreadTranscript).items
            // What the operator typed asks for work; it is not what the work made.
            .filter((item) => item.voice !== 'you')
            .map((item) => item.text),
          thread.repoUrl,
        )
      : [];
  const split = thread ? threads.filter((t) => t.parent_id === thread.id) : [];
  // Everything under this thread, however deep, and of those (and itself)
  // what is at work now: the breakdown the panel gives down to the command.
  const under: ThreadCard[] = [];
  if (thread) {
    const seen = new Set<number>([thread.id]);
    for (let frontier = [thread.id]; frontier.length > 0; ) {
      const next = threads.filter(
        (t) => t.parent_id != null && frontier.includes(t.parent_id) && !seen.has(t.id),
      );
      for (const t of next) seen.add(t.id);
      under.push(...next);
      frontier = next.map((t) => t.id);
    }
  }
  const atWork = thread
    ? [thread, ...under].filter(
        (t) => t.state === 'running' || t.workers.some((w) => w.state === 'working'),
      )
    : [];
  const waitsOn = split.filter((t) => t.relation === 'blocking');
  const asides = split.filter((t) => t.relation !== 'blocking');
  const list = (label: string, tone: string, rows: ThreadCard[]) =>
    rows.length === 0 ? null : (
      <div>
        <p className={cn('text-[11px] uppercase tracking-wide', tone)}>{label}</p>
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.id}>
              <button type="button" className="text-left underline" onClick={() => onPick(row.id)}>
                {row.title}
              </button>{' '}
              <span className={GLYPH[row.state].tone}>{STATE_LABEL[row.state].toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto overscroll-contain border-l bg-card p-3 text-xs lg:block">
      {thread ? (
        // Two tabs: what the thread is and what is at work for it, and what it has made.
        <div role="tablist" aria-label="Beside the thread" className="mb-3 flex gap-1 border-b">
          {(coreId !== null ? CORE_TABS : PLAIN_TABS).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => showTab(name)}
              className={cn(
                '-mb-px border-b-2 py-1 text-[11px] font-semibold uppercase tracking-wide',
                // Four tabs have to fit the width two did.
                coreId !== null ? 'whitespace-nowrap px-1.5' : 'px-2.5',
                tab === name
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tabLabel(name, coreId !== null)}
              {name === 'output' ? <OutputMark thread={thread} /> : null}
            </button>
          ))}
        </div>
      ) : null}
      {thread && tab === 'work' ? <WorkList threadId={thread.id} queryKey={KEY} /> : null}
      {thread && tab === 'brief' ? <BriefPanel threadId={thread.id} queryKey={KEY} /> : null}
      {thread && tab === 'output' ? (
        <div className="mb-4 space-y-3">
          {produced.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Pull requests
              </p>
              <ul className="space-y-0.5">
                {produced.map((pull) => (
                  <li key={pull.href}>
                    <a
                      href={pull.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                      title="Pull request on the web"
                    >
                      ⇄ {pull.label}
                    </a>{' '}
                    <span className="text-muted-foreground">pull request</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <ResultsPanel
            thread={thread}
            whenEmpty={
              produced.length === 0 ? (
                <p className="text-muted-foreground">
                  Nothing made yet. Files this thread and the threads under it add or change, and
                  the pull requests they open, are listed here.
                </p>
              ) : null
            }
          />
        </div>
      ) : null}
      {thread && tab === 'thread' ? (
        <div className="mb-4 space-y-3">
          {thread.blocked ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-warning">Waiting on you</p>
              <p>{thread.blocked}</p>
            </div>
          ) : null}
          {thread.needs.length > 0 ? (
            <div className="border-l-2 border-warning pl-2">
              <p className="text-[11px] uppercase tracking-wide text-warning">! Needs you</p>
              <ul className="space-y-1">
                {thread.needs.map((need) => (
                  <li key={need.key}>
                    {need.reason}
                    {need.detail ? (
                      <span className="line-clamp-3 text-muted-foreground">{need.detail}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground">Answer it above the prompt line.</p>
            </div>
          ) : null}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Now</p>
            <p className={GLYPH[thread.state].tone}>
              <span aria-hidden="true">{GLYPH[thread.state].shape}</span>{' '}
              {STATE_LABEL[thread.state]}
            </p>
            <p className="text-muted-foreground">active {elapsed(thread.activeAt, now)} ago</p>
          </div>
          {atWork.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-success">
                At work · {atWork.length}
              </p>
              <ul className="space-y-1.5">
                {atWork.map((t) => {
                  const working = t.workers.filter((w) => w.state === 'working');
                  return (
                    <li key={t.id} className="rounded border border-success/30 px-1.5 py-1">
                      <p className="flex items-baseline gap-1.5">
                        <PurposeMark purpose={t.purpose} word={false} />
                        {t.id === thread.id ? (
                          <span className="min-w-0 flex-1 truncate font-medium">this thread</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPick(t.id)}
                            className="min-w-0 flex-1 truncate text-left font-medium underline"
                          >
                            {t.title}
                          </button>
                        )}
                        <span className="shrink-0 text-muted-foreground">
                          {elapsed(t.activeAt, now)}
                        </span>
                      </p>
                      {working.length === 0 ? (
                        <p className="text-muted-foreground">
                          {t.kind === 'helper' ? 'a helper at work' : 'starting a session'}
                        </p>
                      ) : (
                        working.map((w) => (
                          <div key={w.session_id}>
                            <p className="truncate text-muted-foreground">
                              {[w.model, w.effort, w.node].filter(Boolean).join(' · ') || w.title}
                            </p>
                            <p className="truncate">
                              {w.command ? (
                                <span className="text-success">› {w.command}</span>
                              ) : (
                                <span className="text-muted-foreground">thinking</span>
                              )}
                            </p>
                            {w.line ? <p className="line-clamp-2">{w.line}</p> : null}
                          </div>
                        ))
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {list(
            'Waits on',
            waitsOn.some((t) => t.state !== 'done') ? 'text-primary' : 'text-muted-foreground',
            waitsOn,
          )}
          {list('Asides from it', 'text-muted-foreground', asides)}
          {thread.queued > 0 ? (
            <p>
              {thread.queued} queued.{' '}
              <span className="text-muted-foreground">/go sends the oldest.</span>
            </p>
          ) : null}
          {thread.conflicts.length > 0 ? (
            <div>
              <p
                className={cn(
                  'text-[11px] uppercase tracking-wide',
                  thread.conflicts.some((c) => c.state === 'open' || c.unruled || c.unexplained)
                    ? 'text-warning'
                    : 'text-muted-foreground',
                )}
              >
                Merge conflicts
              </p>
              <ul className="space-y-1.5">
                {thread.conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    <Link to={`/mergeConflicts?state=any#c${conflict.id}`} className="underline">
                      #{conflict.id}
                    </Link>{' '}
                    <span
                      className={
                        conflict.state === 'open' ? 'text-warning' : 'text-muted-foreground'
                      }
                    >
                      {CONFLICT_STATE[conflict.state].label.toLowerCase()}
                    </span>{' '}
                    in {conflict.repo} on{' '}
                    <BranchLink web={conflict.repoUrl} branch={conflict.branch} />,{' '}
                    {conflict.against === 'main'
                      ? 'with the default branch'
                      : `with "${conflict.thread_id === thread.id ? conflict.otherThread : conflict.thread}"`}
                    <span className="block break-all text-muted-foreground">
                      {conflict.files.join(', ')}
                    </span>
                    {conflict.ruling ? (
                      <span className="block">
                        Ruled by {conflict.ruledBy ? RULED_BY[conflict.ruledBy] : 'nobody'}:{' '}
                        {conflict.ruling}
                      </span>
                    ) : null}
                    {conflict.kept ? (
                      <span className="block">
                        {CONFLICT_KEPT[conflict.kept]}. {conflict.reasoning}
                      </span>
                    ) : null}
                    {conflict.resolutionSha ? (
                      <span className="block text-muted-foreground">
                        settled in commit{' '}
                        <CommitLink web={conflict.repoUrl} sha={conflict.resolutionSha} />
                      </span>
                    ) : null}
                    {conflict.unruled ? (
                      <span className="block text-warning">A side was dropped with no ruling.</span>
                    ) : null}
                    {conflict.unexplained ? (
                      <span className="block text-warning">No reason given yet.</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Sessions
              {tokenLine(thread.workers.map((w) => w.tokens).reduce(addTokens, NO_TOKENS))
                ? ` · ${tokenLine(thread.workers.map((w) => w.tokens).reduce(addTokens, NO_TOKENS))}`
                : ''}
            </p>
            {tokenLine(thread.ownTokens) ? (
              <p
                className="text-muted-foreground"
                title="Model calls Mycroft made for this thread itself: naming it, choosing its model, looking at drafts, checking risky actions. Not counted in the sessions' figure."
              >
                Mycroft's own calls for it: {tokenLine(thread.ownTokens)}
              </p>
            ) : null}
            {thread.workers.length === 0 ? (
              <p className="text-muted-foreground">None yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {thread.workers.map((worker) => (
                  <li key={worker.session_id}>
                    <Link to={`/sessions/${worker.session_id}`} className="underline">
                      {worker.title}
                    </Link>{' '}
                    <PurposeMark purpose={worker.purpose} agent />{' '}
                    <span className="text-muted-foreground">
                      {[
                        worker.state,
                        worker.model,
                        worker.effort,
                        worker.node,
                        worker.permissionMode,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {tokenLine(worker.tokens) ? (
                      <span className="block text-muted-foreground">
                        {tokenLine(worker.tokens)}
                      </span>
                    ) : null}
                    {worker.command ? (
                      <span className="block truncate text-success">› {worker.command}</span>
                    ) : null}
                    {worker.line ? <span className="block">{worker.line}</span> : null}
                    {startedByWords(worker.startedBy, worker.parent) ? (
                      <span className="block text-muted-foreground">
                        {startedByWords(worker.startedBy, worker.parent)}
                      </span>
                    ) : null}
                    <span className="block break-all text-muted-foreground">{worker.cwd}</span>
                    {worker.needsNote ? (
                      <span className="block text-warning">{worker.needsNote}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <PlanPanel threadId={thread.id} queryKey={KEY} onPick={onPick} />
          <div className="border-t pt-2">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Filed under</p>
            {thread.links.length === 0 ? (
              <p className="text-muted-foreground">
                {thread.project ?? 'Nothing yet: /project and a name'}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {[...thread.links]
                  .sort(
                    (x, y) =>
                      ['initiative', 'area', 'repo'].indexOf(x.kind) -
                      ['initiative', 'area', 'repo'].indexOf(y.kind),
                  )
                  .map((link) => (
                    <li key={link.project_id}>
                      <Link to={`/projects/${link.project_id}`} className="underline">
                        {link.name}
                      </Link>{' '}
                      <span className="text-muted-foreground">
                        {link.kind} · {howWords(link.how)}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
            <p className="mt-1 text-muted-foreground">
              model: {thread.model ?? 'the default (/model and a name)'}
            </p>
          </div>
          <div className="border-t pt-2">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              What it is for
            </p>
            <p>
              {thread.purpose ? (
                <PurposeMark purpose={thread.purpose} />
              ) : (
                <span className="text-muted-foreground">Not said: /purpose and a word</span>
              )}
            </p>
            {originWords(thread.origin, thread.originSession) ? (
              <p className="text-muted-foreground">
                Came from: {originWords(thread.origin, thread.originSession)}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      <details open={!thread}>
        <summary className="cursor-pointer text-[11px] uppercase tracking-wide text-muted-foreground">
          Keys
        </summary>
        <dl className="mt-1 space-y-1">
          {HELP.map(([keys, does]) => (
            <div key={keys}>
              <dt className="inline text-foreground">{keys}</dt>{' '}
              <dd className="inline text-muted-foreground">{does}</dd>
            </div>
          ))}
        </dl>
      </details>
    </aside>
  );
}

/**
 * What is kept with nothing yet done with it: notes, and lines queued with
 * /later. Each can be started (a new thread, or the next prompt of the thread
 * it was kept on) or set aside as dealt with.
 */
function KeptPanel({ onClose, onPick }: { onClose: () => void; onPick: (id: number) => void }) {
  const queryClient = useQueryClient();
  const kept = threadApi.kept.useQuery({ queryKey: [...KEY, 'kept'] });
  const [failed, setFailed] = useState<string | null>(null);
  const settle = threadApi.settleKept.useMutation({
    onSuccess: (result) => {
      const answer = result.body as ThreadSaid;
      setFailed(answer.did === 'error' ? answer.message : null);
      void queryClient.invalidateQueries({ queryKey: [...KEY] });
      // Started work is where the operator goes next.
      if (answer.did !== 'error' && answer.did !== 'changed' && answer.thread_id !== null) {
        onPick(answer.thread_id);
        onClose();
      }
    },
    onError: () => setFailed('Mycroft did not answer. Nothing was changed.'),
  });
  const items = kept.data?.status === 200 ? kept.data.body.items : [];
  return (
    <section
      aria-label="Kept"
      className="absolute left-80 right-0 top-0 z-20 max-h-[60%] overflow-y-auto overscroll-contain border-b bg-card p-3 text-xs shadow-lg lg:right-72"
    >
      <header className="flex items-baseline justify-between">
        <h2 className="text-[11px] uppercase tracking-wide text-muted-foreground">
          Kept, with nothing yet done with it
        </h2>
        <button type="button" onClick={onClose} className="text-muted-foreground hover:underline">
          close
        </button>
      </header>
      {failed ? <p className="mt-1 text-warning">{failed}</p> : null}
      {kept.isPending ? (
        <p className="mt-2 text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Nothing is kept.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 border-l-2 border-primary pl-2">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">
                  {item.kind === 'note' ? 'note' : 'queued'} ·{' '}
                  {item.thread ? `on ${item.thread}` : 'no thread'} ·{' '}
                  {new Date(item.at).toLocaleDateString()}
                </p>
                <p className="whitespace-pre-wrap break-words">{item.text}</p>
              </div>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={settle.isPending}
                  onClick={() => settle.mutate({ body: { id: item.id, do: 'start' } })}
                  title={
                    item.thread
                      ? `Send this to "${item.thread}" as its next prompt`
                      : 'Start a new thread for this'
                  }
                  className="rounded border border-success px-2 py-0.5 font-semibold text-success hover:bg-success/10"
                >
                  Start it
                </button>
                <button
                  type="button"
                  disabled={settle.isPending}
                  onClick={() => settle.mutate({ body: { id: item.id, do: 'aside' } })}
                  title="Mark this as dealt with. Nothing is started."
                  className="rounded border px-2 py-0.5 font-semibold hover:bg-muted"
                >
                  Set aside
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ThreadConsole() {
  const now = useNow();
  const canSay = useCan(caps.say);
  const queryClient = useQueryClient();
  useLiveInvalidate(null, EVENTS, KEYS);

  // Which threads are open is in the address, so a reload or a shared link
  // lands on the same view.
  const [params, setParams] = useSearchParams();
  const selected = params.get('t') ?? '';
  const selection = useMemo(
    () =>
      selected
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    [selected],
  );
  const select = useCallback(
    (ids: number[]) =>
      setParams(ids.length > 0 ? { t: ids.slice(-MAX_PANES).join(',') } : {}, { replace: true }),
    [setParams],
  );
  // The needs-you list fills the main window in place of a thread.
  const needsView = params.get('view') === 'needs' && selection.length === 0;
  const openNeeds = useCallback(() => setParams({ view: 'needs' }, { replace: true }), [setParams]);

  const overview = threadApi.overview.useQuery({ queryKey: [...KEY, 'overview'] });
  const needItems = useMemo(
    () => (overview.data?.status === 200 ? overview.data.body.needsYou : []),
    [overview.data],
  );
  // The item the prompt is aimed at while the list is open; the first when none is chosen.
  const [pick, setPick] = useState<string | null>(null);
  const picked = needsView
    ? (needItems.find((item) => item.key === pick) ?? needItems[0] ?? null)
    : null;
  const target = needsView ? (picked?.thread_id ?? null) : targetOf(selection);
  // Mycroft's own threads always have the System section at the foot of the
  // list. The switch says whether they are also listed among the operator's
  // (grouped by state or machine; by project, System is their only heading)
  // and whether what Mycroft did in the background shows in a thread's lines.
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const grouping = operator.settings.threadGrouping;
  const everyThread = useMemo(
    () => (overview.data?.status === 200 ? (overview.data.body.threads as ThreadCard[]) : []),
    [overview.data],
  );
  // With a thread open, what waits on the operator is counted for its chain
  // only: the thread it sits under at the top, and everything below that. The
  // operator, 2026-12-28: needs from thread 191 showed while working in 205.
  const chainNeeds = useMemo(() => {
    const open = targetOf(selection);
    if (open === null || needsView) return null;
    const ids = chainOf(everyThread, open);
    return needItems.filter((item) => item.thread_id !== null && ids.has(item.thread_id)).length;
  }, [selection, needsView, everyThread, needItems]);
  const listed = useMemo(
    () =>
      listThreads(
        inList(everyThread).filter(
          (t) => t.owner !== 'mycroft' || (showOwn && grouping !== 'project'),
        ),
        grouping,
      ),
    [everyThread, showOwn, grouping],
  );
  const systemListed = useMemo(
    () =>
      listThreads(
        everyThread.filter((t) => t.owner === 'mycroft'),
        'project',
      ),
    [everyThread],
  );
  const threads = useMemo(() => {
    const byId = new Map<number, ThreadCard>();
    for (const row of [...listed, ...systemListed]) byId.set(row.thread.id, row.thread);
    return [...byId.values()];
  }, [listed, systemListed]);
  const [systemOpen, setSystemOpen] = useState(readSystemOpen);
  const onSystemOpen = (open: boolean) => {
    setSystemOpen(open);
    writeSystemOpen(open);
  };
  // The primary threads shown with everything under them; the rest show only what matters now.
  const [openFolds, setOpenFolds] = useState<ReadonlySet<number>>(new Set());
  // The headings shown in full.
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const rail = useMemo(
    () => stepRail(listed, openFolds, selection, openGroups),
    [listed, openFolds, selection, openGroups],
  );
  const systemRail = useMemo(
    () => stepRail(systemListed, openFolds, selection, openGroups),
    [systemListed, openFolds, selection, openGroups],
  );
  const focused = threads.find((t) => t.id === target) ?? null;

  // The prompt's history is the history of where it is aimed.
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', target ?? 'general'],
    queryData: { query: target === null ? {} : { thread_id: target } },
  });
  const recorded =
    transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript).history : [];
  // What was typed at this prompt, in this browser; the server's record of
  // the operator's own lines stands in until there is any (see typed.ts).
  const [typed, setTyped] = useState(() => readTyped(target));
  const history = typed.length > 0 ? typed : recorded;

  const [text, setText] = useState(() => readDraft(target));
  // How far back in the history the box is showing; 0 is the unsent line.
  const [back, setBack] = useState(0);
  const [status, setStatus] = useState<ThreadSaid | null>(null);
  // "Mycroft is reading it" is about one line, where it was typed. Elsewhere
  // (taken into the thread it became, or moved by hand) it describes nothing
  // on screen and is not shown; once the line has been read, what came of it
  // is shown in its place.
  const heard = useRef<{ at: number | null; entry: number | undefined } | null>(null);
  const type = (value: string) => {
    setText(value);
    if (back === 0) writeDraft(target, value);
  };
  const recall = (steps: number) => {
    setBack(steps);
    setText(steps === 0 ? readDraft(target) : (history[history.length - steps] ?? ''));
  };

  const wrap = useRef<HTMLDivElement>(null);
  const focusPrompt = useCallback(() => wrap.current?.querySelector('textarea')?.focus(), []);

  // Which thread the operator was just sent to for something that needs them,
  // and how many times: the count changing is what makes its block draw the eye.
  const [attend, setAttend] = useState<{ id: number; n: number } | null>(() => {
    // Arriving by a link from an alert or the header's count.
    const first = selection[0];
    return params.get('need') && first !== undefined ? { id: first, n: 1 } : null;
  });
  // Sent from the needs-you list to a thread: its needs block draws the eye.
  const goNeed = (id: number) => {
    select([id]);
    setAttend((before) => ({ id, n: (before?.n ?? 0) + 1 }));
    focusPrompt();
  };
  const [background, setBackground] = useState<BackgroundMode>(readBackground);
  const onBackground = (mode: BackgroundMode) => {
    setBackground(mode);
    try {
      localStorage.setItem(BACKGROUND_KEY, mode);
    } catch {
      // It still holds for this visit.
    }
  };
  // A change of aim brings that thread's unsent line with it.
  useEffect(() => {
    const draft = readDraft(target);
    setText(draft);
    setTyped(readTyped(target));
    setBack(0);
    focusPrompt();
    // Once the draft is in the box, the caret goes back where it was left.
    const caret = readCaret(target);
    const frame = requestAnimationFrame(() => {
      const area = wrap.current?.querySelector('textarea');
      if (!area || !caret || area.value !== draft) return;
      area.setSelectionRange(Math.min(caret[0], draft.length), Math.min(caret[1], draft.length));
    });
    return () => cancelAnimationFrame(frame);
  }, [target, focusPrompt]);
  // Remember the caret as it moves (typing, clicking, arrow keys).
  useEffect(() => {
    const onMove = () => {
      const area = wrap.current?.querySelector('textarea');
      if (area && document.activeElement === area && back === 0) {
        writeCaret(target, area.selectionStart, area.selectionEnd);
      }
    };
    document.addEventListener('selectionchange', onMove);
    return () => document.removeEventListener('selectionchange', onMove);
  }, [target, back]);
  // The box's height follows its text, wrapped lines included. The text is
  // read from the box itself; it is named only so the fit reruns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reruns on each change of text
  useLayoutEffect(() => {
    const area = wrap.current?.querySelector('textarea');
    if (area) fitPrompt(area);
  }, [text]);
  useEffect(() => {
    const area = wrap.current?.querySelector('textarea');
    if (!area) return;
    const watch = new ResizeObserver(() => fitPrompt(area));
    watch.observe(wrap.current!);
    return () => watch.disconnect();
  }, []);
  // Typing anywhere on the page goes to the prompt, so it never has to be
  // clicked. A key chord is left alone, or copying from the transcript breaks.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) return;
      const at = document.activeElement;
      if (at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement) return;
      focusPrompt();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusPrompt]);

  // The line typed to Mycroft that is being followed to the thread it opens.
  const following = useRef<{ entry: number; from: number | null } | null>(null);
  const opened = overview.data?.status === 200 ? overview.data.body.opened : undefined;
  const readLines = overview.data?.status === 200 ? overview.data.body.answered : undefined;
  const cameOf = readLines?.find((a) => a.entry_id === heard.current?.entry)?.outcome;
  // "New thread: ... Naming it and finding its project." is true only until
  // the thread has a session at work; after that it is old news.
  const startedIsOld =
    status?.did === 'started' &&
    (status.thread_id !== target || (focused?.workers.length ?? 0) > 0);
  const shown = startedIsOld
    ? null
    : status?.did !== 'heard'
      ? status
      : heard.current?.at !== target
        ? null
        : cameOf
          ? { ...status, message: cameOf }
          : status;
  useEffect(() => {
    const wait = following.current;
    if (!wait || !opened) return;
    const made = opened.find((o) => o.entry_id === wait.entry);
    if (!made) return;
    following.current = null;
    // Only when the operator is still where they typed it and has not begun
    // another line: they are never pulled away from something they moved on to.
    if (target === wait.from && text === '') select([made.thread_id]);
  }, [opened, target, text, select]);

  // The box is cleared the moment a line is sent, so the operator sees at once
  // that it went in (2026-12-28: the text sat there while Mycroft read it); a
  // line Mycroft could not take is put back to be put right.
  const restore = (line: string) => {
    setText((now) => (now === '' ? line : now));
    writeDraft(target, line);
  };
  const say = threadApi.say.useMutation({
    onSuccess: (result, variables) => {
      const answer = result.body as ThreadSaid;
      const sentText = variables.body.text;
      setStatus(answer);
      void queryClient.invalidateQueries({ queryKey: [...KEY] });
      // A line Mycroft could not act on goes back in the box to be put right.
      if (answer.did === 'error') {
        restore(sentText);
        return;
      }
      // A reply from the needs-you list takes the operator into its thread.
      if (needsView && target !== null) select([target]);
      if (answer.did === 'focus' && answer.thread_id !== null) select([answer.thread_id]);
      // A line Mycroft sent somewhere other than where it was typed (a closed
      // child relays to the thread it came from) takes the operator there, to
      // see it answered. An @name line was aimed elsewhere on purpose, and the
      // operator stays where they are.
      if (
        answer.did === 'sent' &&
        answer.thread_id !== null &&
        target !== null &&
        answer.thread_id !== target &&
        !sentText.trimStart().startsWith('@')
      )
        select([answer.thread_id]);
      // A line that started a thread takes the operator into it.
      if (answer.did === 'started' && answer.thread_id !== null) select([answer.thread_id]);
      // A line Mycroft is still reading may become a thread: remember where the
      // operator was, to follow it there when it does.
      if (answer.did === 'heard') heard.current = { at: target, entry: answer.entry_id };
      if (answer.did === 'heard' && answer.entry_id !== undefined)
        following.current = { entry: answer.entry_id, from: target };
    },
    onError: (_error, variables) => {
      restore(variables.body.text);
      setStatus({
        did: 'error',
        thread_id: target,
        message: 'Mycroft did not answer. The line is back in the box.',
      });
    },
  });
  // While a prompt is typed for a thread, Mycroft looks at it now and then to
  // see whether it is turning into different work. It is looked at when typing
  // pauses, never on the way to being sent, so it holds nothing up.
  const nudge = focused?.nudge ?? null;
  const checked = useRef(new Map<number, string>());
  const suggest = threadApi.suggest.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...KEY, 'overview'] }),
  });
  const look = suggest.mutate;
  const looking = suggest.isPending;
  useEffect(() => {
    if (target === null || !canSay || looking || back !== 0) return;
    if (!worthChecking(text, checked.current.get(target))) return;
    const timer = setTimeout(() => {
      checked.current.set(target, text.trim());
      look({ body: { text, thread_id: target } });
    }, SUGGEST_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, target, canSay, looking, back, look]);

  const answered = (result: { body: unknown }) => {
    const answer = result.body as ThreadSaid;
    setStatus(answer);
    void queryClient.invalidateQueries({ queryKey: [...KEY] });
    // Taking a split moves the operator, and the line they are typing, into
    // the new thread, so they carry on typing without a break.
    if (answer.did === 'focus' && answer.thread_id !== null && answer.thread_id !== target) {
      writeDraft(answer.thread_id, text);
      writeDraft(target, '');
      select([answer.thread_id]);
    }
  };
  const arrange = threadApi.arrange.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...KEY, 'overview'] }),
  });
  const take = threadApi.takeNudge.useMutation({ onSuccess: answered });
  const drop = threadApi.dropNudge.useMutation({ onSuccess: answered });

  // Starting a thread from a notice: the operator's words, with the notice under them.
  const fromNotice = threadApi.settleNotice.useMutation({
    onSuccess: (result) => {
      const answer = result.body as ThreadSaid;
      setStatus(answer);
      void queryClient.invalidateQueries({ queryKey: [...KEY] });
      if (answer.did === 'error') return;
      writeDraft(target, '');
      setText('');
      if (answer.thread_id !== null) select([answer.thread_id]);
    },
  });
  const submit = () => {
    if (text.trim() === '' || fromNotice.isPending) return;
    if (picked?.kind === 'notice' && picked.notice_id !== null) {
      fromNotice.mutate({ body: { id: picked.notice_id, do: 'start', text: text.trim() } });
      return;
    }
    setTyped(noteTyped(target, text));
    setAsMessage(false);
    if (answering) {
      const words = text.trim();
      writeDraft(target, '');
      setText('');
      setBack(0);
      setStatus({ did: 'sent', thread_id: target, message: `Answered: ${whatItAsks(answering)}` });
      needActs.reply(answering, words);
      return;
    }
    const line = text;
    writeDraft(target, '');
    setText('');
    setBack(0);
    setStatus({ did: 'sent', thread_id: target, message: 'Sent. Mycroft has your line.' });
    say.mutate({ body: { text: line, thread_id: target } });
  };

  const onKeys = (event: React.KeyboardEvent) => {
    if (needsView && needsKeys(event)) return;
    // Alt 1 to Alt 9 make the choices of the item shown in the yellow card.
    const altDigit = /^Digit([1-9])$/.exec(event.code);
    if (!needsView && aimed && event.altKey && altDigit) {
      const choice = dockChoices[Number(altDigit[1]) - 1];
      if (choice) {
        event.preventDefault();
        needActs.run(aimed, choice.act);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
      return;
    }
    // By the key's place on the keyboard: on a Mac, Alt N types a mark, not an n.
    if (event.altKey && event.code === 'KeyN') {
      event.preventDefault();
      openNeeds();
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const next = step(
        // Only what is listed: a folded helper is not a step.
        [...rail, ...(systemOpen ? systemRail : [])].flatMap((item) =>
          item.kind === 'row' ? [item.row.thread.id] : [],
        ),
        selection[selection.length - 1] ?? null,
        event.key === 'ArrowDown' ? 1 : -1,
      );
      if (next === null) return;
      select(event.shiftKey ? [...selection.filter((id) => id !== next), next] : [next]);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      // The first Esc leaves a suggestion; the next goes back to the general line.
      if (nudge) drop.mutate({ body: { id: nudge.id } });
      else select([]);
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      const done = completeName(text, threads);
      if (done !== null) {
        event.preventDefault();
        type(done);
      } else if (nudge && !take.isPending) {
        event.preventDefault();
        take.mutate({ body: { id: nudge.id } });
      }
      return;
    }
    const area = event.target instanceof HTMLTextAreaElement ? event.target : null;
    if (!area || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (
      event.key === 'ArrowUp' &&
      back < history.length &&
      caretAtEdge(text, area.selectionStart, 'first')
    ) {
      event.preventDefault();
      recall(back + 1);
    } else if (
      event.key === 'ArrowDown' &&
      back > 0 &&
      caretAtEdge(text, area.selectionEnd, 'last')
    ) {
      event.preventDefault();
      recall(back - 1);
    }
  };

  const needActs = useNeedActs(focusPrompt);
  // What waits on the operator in each open thread and the threads under it,
  // for that pane's yellow card, and which item each card shows.
  const [dockKeys, setDockKeys] = useState<Record<number, string>>({});
  const dockItemsFor = (id: number) => {
    const ids = new Set([id, ...threadsBelow(everyThread, id).map((t) => t.id)]);
    return needItems.filter((item) => item.thread_id !== null && ids.has(item.thread_id));
  };
  // The prompt line answers the item shown for the thread it is aimed at,
  // unless the operator says this line is a message to the thread instead.
  const [asMessage, setAsMessage] = useState(false);
  const aimed =
    !needsView && target !== null ? shownOf(dockItemsFor(target), dockKeys[target] ?? null) : null;
  const answering = aimed && typeable(aimed) && !asMessage ? aimed : null;
  const dockChoices = aimed
    ? choicesOf(aimed).filter((c) => c.act.do !== 'reply' && c.act.do !== 'start')
    : [];
  // Keys while the needs-you list is open; true when the key was used.
  const needsKeys = (event: React.KeyboardEvent): boolean => {
    const bare = !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey;
    // Up and down choose an item while nothing is typed.
    if (bare && text === '' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      setPick(
        stepKey(
          needItems.map((item) => item.key),
          picked?.key ?? null,
          event.key === 'ArrowDown' ? 1 : -1,
        ),
      );
      return true;
    }
    // Alt 1 to Alt 9 make the focused item's choices, by the key's place.
    const digit = /^Digit([1-9])$/.exec(event.code);
    if (event.altKey && digit && picked) {
      const choice = choicesOf(picked)[Number(digit[1]) - 1];
      if (choice) {
        event.preventDefault();
        needActs.run(picked, choice.act);
      }
      return true;
    }
    // Enter with nothing typed opens the item's thread.
    if (bare && event.key === 'Enter' && text === '') {
      event.preventDefault();
      if (picked?.thread_id != null) goNeed(picked.thread_id);
      return true;
    }
    if (event.key === 'Escape' && !nudge) {
      event.preventDefault();
      setParams({}, { replace: true });
      return true;
    }
    return false;
  };

  const seen = threadApi.seen.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...KEY, 'overview'] }),
  });
  const finished = useFinished(
    threads,
    selection,
    (id) => select([id]),
    (ids) => {
      if (canSay && !seen.isPending) seen.mutate({ body: { ids } });
    },
  );
  const running = threads.filter((t) => t.state === 'running').length;
  const queuedForRoom = threads.filter((t) => t.state === 'waiting').length;
  const capacity = overview.data?.status === 200 ? overview.data.body.capacity : null;
  const quotas = overview.data?.status === 200 ? overview.data.body.quotas : [];
  const nodes = overview.data?.status === 200 ? overview.data.body.nodes : [];
  const operations = overview.data?.status === 200 ? overview.data.body.operations : [];
  const backlog = overview.data?.status === 200 ? overview.data.body.backlog : null;
  // With core threads in the list the top bar counts pieces of work, not
  // sessions; null until the server says how many pieces each has under way.
  const underWay = capacity ? piecesUnderWay(everyThread, capacity.working) : null;
  const room = capacity ? placesFree(capacity) : 0;
  const kept = backlog ? backlogLine(backlog) : null;
  const [keptOpen, setKeptOpen] = useState(false);
  // While the console is on screen the page itself neither scrolls nor
  // bounces at its edges; put back as it was when the console is left.
  useEffect(() => {
    const root = document.documentElement;
    const was = { overflow: root.style.overflow, bounce: root.style.overscrollBehavior };
    root.style.overflow = 'hidden';
    root.style.overscrollBehavior = 'none';
    window.scrollTo(0, 0);
    return () => {
      root.style.overflow = was.overflow;
      root.style.overscrollBehavior = was.bounce;
    };
  }, []);
  const aim = picked
    ? picked.kind === 'notice'
      ? `new thread from "${picked.title}"`
      : `reply to ${picked.title}`
    : target !== null
      ? (focused?.title ?? `thread ${target}`)
      : selection.length > 1
        ? `mycroft (${selection.length} threads open)`
        : 'mycroft';

  return (
    // Pinned to the window and not a scrolling box at all (overflow-clip):
    // nothing, typed, scrolled or done by the page itself, can slide the
    // console upward and leave the prompt part-way up the screen. Only the
    // three columns inside it scroll, each within itself.
    <div className="fixed inset-0 flex flex-col overflow-clip bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold">
          <img src="/favicon.svg" alt="" className="h-5 w-5" />
          mycroft
        </span>
        <button
          type="button"
          onClick={() => (needsView ? setParams({}, { replace: true }) : openNeeds())}
          aria-pressed={needsView}
          title="Everything waiting on you, in one list (Alt N)"
          className={cn(
            'hover:underline',
            needItems.length > 0 ? 'text-warning' : 'text-muted-foreground',
            needsView ? 'font-semibold underline' : '',
          )}
        >
          {chainNeeds === null
            ? `${needItems.length} need${needItems.length === 1 ? 's' : ''} you`
            : `${chainNeeds} need${chainNeeds === 1 ? 's' : ''} you here`}
        </button>
        {chainNeeds !== null && needItems.length > chainNeeds ? (
          <button
            type="button"
            onClick={openNeeds}
            title="Waiting on you in other threads (Alt N lists them all)"
            className="text-muted-foreground hover:underline"
          >
            {needItems.length - chainNeeds} elsewhere
          </button>
        ) : null}
        <span className="text-muted-foreground">{running} running</span>
        {capacity ? (
          <Link
            to="/workLimits"
            className={cn(
              'hover:underline',
              capacity.limit !== null && capacity.working >= capacity.limit
                ? 'text-primary'
                : 'text-muted-foreground',
            )}
            title={
              underWay === null
                ? 'Sessions working now, and how many may at once. Open the limits.'
                : `Pieces of work under way in Mycroft's threads, and sessions working for the others. ${
                    capacity.limit === null
                      ? `${capacity.working} ${capacity.working === 1 ? 'session' : 'sessions'} working, with no limit on how many may`
                      : `${capacity.working} of ${capacity.limit} sessions working`
                  }. Open the limits.`
            }
          >
            {underWay === null ? (
              <>
                {capacity.working}
                {capacity.limit === null ? '' : ` of ${capacity.limit}`} session
                {capacity.limit === null && capacity.working === 1 ? '' : 's'} working
              </>
            ) : (
              // The limit is shown again, as it was when sessions were counted.
              underWayWords(underWay, capacity.limit)
            )}
            {queuedForRoom > 0 ? ` · ${queuedForRoom} waiting for room` : ''}
          </Link>
        ) : null}
        {kept ? (
          <button
            type="button"
            onClick={() => setKeptOpen((open) => !open)}
            aria-expanded={keptOpen}
            className={cn(
              'hover:underline',
              capacity && room !== 0 ? 'text-success' : 'text-muted-foreground',
            )}
            title={
              capacity?.held
                ? `${capacity.held} Kept with nothing yet done with them: ${kept}. Open the list.`
                : `There is room to start more work, and these are kept with nothing yet done with them: ${kept}. Open the list to start one or set it aside.`
            }
          >
            {capacity?.held
              ? 'no room now'
              : room === null
                ? 'room for more'
                : `room for ${room} more`}{' '}
            · {kept} kept
          </button>
        ) : capacity?.held ? (
          <span className="text-muted-foreground" title={capacity.held}>
            no room now
          </span>
        ) : null}
        {operations.map((op) => {
          const line = operationLine(op, now);
          const tone =
            op.state === 'failed'
              ? 'text-destructive'
              : op.state === 'done'
                ? 'text-success'
                : op.state === 'running'
                  ? 'text-primary'
                  : 'text-muted-foreground';
          const title = `Deployment #${op.id}: ${op.ref} to ${op.target}${op.url ? '. Opens the run.' : op.thread_id !== null ? '. Opens its thread.' : ''}`;
          return op.url ? (
            <a
              key={`op${op.id}`}
              href={op.url}
              target="_blank"
              rel="noreferrer"
              className={cn('hover:underline', tone)}
              title={title}
            >
              {line}
            </a>
          ) : (
            <button
              key={`op${op.id}`}
              type="button"
              onClick={() => (op.thread_id !== null ? select([op.thread_id]) : undefined)}
              className={cn('hover:underline', tone)}
              title={title}
            >
              {line}
            </button>
          );
        })}
        {quotas.map((quota) => {
          const line = quotaLine(quota, now);
          const full = quota.windows.some(
            (w) => (w.resetsAt === null || new Date(w.resetsAt) > now) && w.usedPercent >= 100,
          );
          return line ? (
            <Link
              key={quota.account_id}
              to={`/accounts/${quota.account_id}`}
              className={cn('hover:underline', full ? 'text-warning' : 'text-muted-foreground')}
              title={`${quota.name}: how much of its limits is used, as last read from a session`}
            >
              {quotas.length > 1 ? `${quota.name}: ` : ''}
              {line}
            </Link>
          ) : null;
        })}
        {nodes.map((node) => (
          <Link
            key={node.machine_id}
            to="/nodeLoads"
            className="text-muted-foreground hover:underline"
            title={`${node.name}: its load as a percent of its ${node.cores} cores, and its memory, read ${new Date(node.readAt).toLocaleTimeString()}. Open the readings.`}
          >
            {node.name}: {nodeLoadLine(node)}
          </Link>
        ))}
        <span className="ml-auto flex gap-4 text-muted-foreground">
          <button
            type="button"
            title="What the list of threads is grouped by: how pressing each is, what it is filed under, or the machine it runs on"
            onClick={() =>
              void operator.save({
                threadGrouping:
                  THREAD_GROUPING[
                    (THREAD_GROUPING.indexOf(grouping) + 1) % THREAD_GROUPING.length
                  ] ?? 'state',
              })
            }
            className="hover:text-foreground"
          >
            group: <span className="text-primary">{grouping}</span>
          </button>
          {finished.canNotify ? (
            <button
              type="button"
              title="Whether the desktop is told when a thread's work stops while you are looking elsewhere. Turning it on asks the browser's permission."
              onClick={() => void finished.setNotify(!finished.notify)}
              className="hover:text-foreground"
            >
              notify: <span className="text-primary">{finished.notify ? 'on' : 'off'}</span>
            </button>
          ) : null}
          <OwnToggle
            show={showOwn}
            onChange={(show) => void operator.save({ showMycroftThreads: show })}
          />
          <Link to="/console/tree" className="hover:underline">
            Threads
          </Link>
          <Link to="/sessions" className="hover:underline">
            Sessions
          </Link>
          <Link to="/threads" className="hover:underline">
            Admin
          </Link>
        </span>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <Rail
          {...(canSay
            ? { onArrange: (pinned: number[]) => arrange.mutate({ body: { pinned } }) }
            : {})}
          items={rail}
          all={listed}
          waiting={needItems}
          system={{
            items: systemRail,
            all: systemListed,
            open: systemOpen,
            onOpen: onSystemOpen,
          }}
          openGroups={openGroups}
          onGroup={(group) =>
            setOpenGroups((was) => {
              const next = new Set(was);
              if (!next.delete(group)) next.add(group);
              return next;
            })
          }
          onFold={(parent) =>
            setOpenFolds((was) => {
              const next = new Set(was);
              if (!next.delete(parent)) next.add(parent);
              return next;
            })
          }
          selection={selection}
          finished={finished.unread}
          now={now}
          onPick={(id, add) => {
            select(
              add
                ? selection.includes(id)
                  ? selection.filter((other) => other !== id)
                  : [...selection, id]
                : [id],
            );
            focusPrompt();
          }}
        />
        {keptOpen ? (
          <KeptPanel onClose={() => setKeptOpen(false)} onPick={(id) => select([id])} />
        ) : null}
        <main className="flex min-w-0 flex-1">
          {needsView ? (
            <NeedsList
              items={needItems}
              focus={picked?.key ?? null}
              now={now}
              onFocus={(key) => {
                setPick(key);
                focusPrompt();
              }}
              onOpen={goNeed}
              acts={needActs}
            />
          ) : selection.length === 0 ? (
            <Pane
              threadId={null}
              now={now}
              threads={threads}
              onPick={(id) => select([id])}
              attend={0}
              background={background}
              onBackground={onBackground}
              showOwn={showOwn}
            />
          ) : (
            selection.map((id) => (
              <Pane
                key={id}
                threadId={id}
                now={now}
                threads={threads}
                onPick={(to) => select([to])}
                attend={attend?.id === id ? attend.n : 0}
                // When it stopped: as this page saw it, else as the server recorded it.
                endedAt={
                  finished.ended.get(id) ??
                  ((at) => (at ? new Date(at) : undefined))(
                    threads.find((t) => t.id === id)?.stoppedAt,
                  )
                }
                background={background}
                onBackground={onBackground}
                showOwn={showOwn}
                dock={{
                  items: dockItemsFor(id),
                  shownKey: dockKeys[id] ?? null,
                  onShow: (key) => setDockKeys((keys) => ({ ...keys, [id]: key })),
                  acts: needActs,
                }}
              />
            ))
          )}
        </main>
        <Context thread={focused} threads={threads} now={now} onPick={(id) => select([id])} />
      </div>
      <footer className="border-t bg-card">
        {nudge ? (
          <p role="status" className="flex items-baseline gap-2 border-b px-4 py-1 text-xs">
            <span aria-hidden="true" className="text-primary">
              ⑂
            </span>
            <span className="min-w-0 flex-1 truncate">
              {nudge.source === 'session' ? 'Its session suggests: ' : ''}
              {nudge.kind === 'rename' ? 'Rename this thread to ' : 'New thread '}
              <span className="text-primary">"{nudge.title}"</span>
              {nudge.kind === 'split'
                ? nudge.relation === 'aside'
                  ? ', as an aside'
                  : ', which this one waits on'
                : ''}
              {nudge.carries > 0
                ? `, taking ${nudge.carries} earlier ${nudge.carries === 1 ? 'prompt' : 'prompts'}`
                : ''}
              ?
              {nudge.reason ? <span className="text-muted-foreground"> {nudge.reason}</span> : null}
            </span>
            <span className="shrink-0 text-muted-foreground">
              Tab takes it · Esc leaves it · or keep typing
            </span>
          </p>
        ) : null}
        <p
          role="status"
          className={cn(
            'min-h-6 truncate px-4 pt-1 text-xs',
            status?.did === 'error' ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {shown ? `↳ ${shown.message}` : ''}
        </p>
        {aimed && typeable(aimed) ? (
          <p className="flex items-baseline gap-2 px-4 text-xs">
            {answering ? (
              <>
                {/* In a core thread the question is in the yellow box just above: it is not said again. */}
                <span className="min-w-0 truncate font-semibold text-warning">
                  {focused?.core
                    ? 'Answering the question above.'
                    : `Answering: ${whatItAsks(answering)}`}
                </span>
                <button
                  type="button"
                  onClick={() => setAsMessage(true)}
                  className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {focused?.core
                    ? 'send as a message instead'
                    : 'send as a message to the thread instead'}
                </button>
              </>
            ) : (
              <>
                <span className="text-muted-foreground">Sending as a message to the thread.</span>
                <button
                  type="button"
                  onClick={() => setAsMessage(false)}
                  className="text-warning underline-offset-2 hover:underline"
                >
                  answer the question instead
                </button>
              </>
            )}
          </p>
        ) : null}
        {/* Keys are read here, on their way to the field, so the field kit's
            own textarea is used as it is. */}
        <div ref={wrap} onKeyDownCapture={onKeys} className="flex items-start gap-2 px-4 pb-3 pt-1">
          <span
            className={cn(
              'max-w-[40%] shrink-0 truncate pt-2',
              focused?.state === 'done' ? 'text-muted-foreground' : 'text-primary',
            )}
            title={aim}
          >
            {focused?.state === 'done' ? '✓ closed · ' : ''}
            {aim} ›
          </span>
          <TextareaField
            className="min-w-0 flex-1"
            label={`Prompt for ${aim}`}
            hideLabel
            mono
            rows={1}
            value={text}
            onChange={type}
            disabled={!canSay}
            placeholder={
              canSay
                ? picked?.kind === 'notice'
                  ? 'Say what you want done, and a thread starts from this notice. Or Alt 2 dismisses it.'
                  : picked
                    ? `Type to reply to "${picked.title}"; it takes you into the thread.`
                    : answering
                      ? 'Type your answer to the question in the yellow box, and press Enter.'
                      : target === null
                        ? 'What do you want done? A plain line starts a new thread.'
                        : focused?.core && focused.state !== 'done'
                          ? 'Say it to Mycroft here.'
                          : focused
                            ? conditionOf(focused).typing
                            : 'Say something to this thread.'
                : 'You are not allowed to type here.'
            }
          />
        </div>
      </footer>
    </div>
  );
}
