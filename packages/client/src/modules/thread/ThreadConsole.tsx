import { addTokens, NO_TOKENS, tokenLine } from '@app/shared/agentSession/tokenUse.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { THREAD_DEPTH } from '@app/shared/thread/threadConsole.js';
import type {
  ThreadCard,
  ThreadDepth,
  ThreadTree,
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
  MAX_PANES,
  STATE_LABEL,
  SUGGEST_PAUSE_MS,
  type ListedThread,
  type ListGroup,
  GROUP_LABEL,
  arrangePins,
  needsYou,
  caretAtEdge,
  completeName,
  handle,
  listThreads,
  step,
  targetOf,
  worthChecking,
} from './consoleModel.js';
import {
  KEPT as CONFLICT_KEPT,
  RULED_BY,
  STATE as CONFLICT_STATE,
} from '../mergeConflict/words.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { threadApi } from './thread.api.js';
import { SessionCard } from './ThreadCards.js';
import { foldTree, type Branch } from './treeModel.js';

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

// How a thread that split out of another is marked: one its parent waits on,
// and one its parent only gave rise to.
export const SPLIT_MARK = {
  blocking: { shape: '↳', tone: 'text-primary', says: 'its parent waits on it' },
  aside: { shape: '⤷', tone: 'text-muted-foreground', says: 'an aside from its parent' },
} as const;

export const GLYPH: Record<ThreadCard['state'], { shape: string; tone: string }> = {
  needs_you: { shape: '!', tone: 'text-warning' },
  running: { shape: '●', tone: 'text-success' },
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
      title="Show or hide the threads Mycroft keeps of its own work"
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

/**
 * What is working under a thread, in the list: its sessions as small cards with
 * their sub-agents inside. The record of what Mycroft did and of each tool
 * call is not listed here; it is behind the counts on the threads screen.
 */
function SubRows({ branches, depth, now }: { branches: Branch[]; depth: ThreadDepth; now: Date }) {
  const sessions = branches.filter((b) => b.node.kind === 'session');
  if (sessions.length === 0) return null;
  return (
    <ul className="space-y-1 pb-1.5 pl-7 pr-2">
      {sessions.map((session) => (
        <SessionCard key={session.node.id} branch={session} depth={depth} now={now} compact />
      ))}
    </ul>
  );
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

const HELP: [string, string][] = [
  ['text', 'a prompt: for the thread in focus, or a new thread'],
  ['/new text', 'a new thread, even with one in focus'],
  ['/note text', 'filed; nothing is started'],
  ['/later text', 'queued; /go sends it on'],
  ['@name text', 'send to a thread by a word of its title'],
  ['@name', 'focus that thread (Tab completes)'],
  ['/title text', 'rename the thread'],
  ['/title', 'Mycroft names it again from its latest prompts'],
  ['/pin  /unpin', 'keep it at the top of the list (or drag it there)'],
  ['/project name', 'say which project it works in'],
  ['/model name', 'the model its next session starts on'],
  ['/split text', 'a new thread this one waits on'],
  ['/aside text', 'a new thread this one does not wait on'],
  ['Tab', 'take a suggested split or rename (Esc leaves it)'],
  ['/done  /reopen', 'close the thread, or open it again'],
  ['Alt ↑ ↓', 'move through the threads'],
  ['Alt N', 'go to the thread that has waited on you longest'],
  ['Alt Shift ↑ ↓', 'open another thread beside this one'],
  ['Esc', 'back to the general line'],
  ['↑ ↓', 'earlier lines typed here'],
  ['Shift Enter', 'a new line in the prompt'],
];

function Rail({
  threads,
  selection,
  now,
  onPick,
  under,
  showDepth,
  onArrange,
}: {
  /** The new pinned list after a drag or a pin button; absent when the operator may not change it. */
  onArrange?: (pinned: number[]) => void;
  threads: ListedThread[];
  selection: number[];
  now: Date;
  onPick: (id: number, add: boolean) => void;
  /** What sits under each thread, by its id, when threads are opened up. */
  under: Map<number, Branch[]>;
  showDepth: ThreadDepth;
}) {
  let last: ListGroup | null = null;
  const pinned = threads
    .filter((r) => r.group === 'pinned' && r.depth === 0)
    .map((r) => r.thread.id);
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
  return (
    <nav
      aria-label="Threads"
      className="hidden w-72 shrink-0 overflow-y-auto border-r bg-card md:block"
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
      <ul>
        {threads.map(({ thread, depth, group }) => {
          const heading = group !== last;
          last = group;
          const isPinned = group === 'pinned';
          // A thread listed under another moves with it, so only the top of a tree is dragged.
          const movable = onArrange !== undefined && depth === 0;
          const mark = depth > 0 && thread.relation ? SPLIT_MARK[thread.relation] : null;
          const picked = selection.includes(thread.id);
          const busy = thread.workers.filter((w) => w.state === 'working');
          return (
            <li
              key={thread.id}
              className="group/row relative"
              {...(depth === 0
                ? target(thread.id, isPinned ? { pin: true, before: thread.id } : { pin: false })
                : {})}
            >
              {heading ? (
                <p className="px-3 pb-1 pt-3 text-[11px] uppercase tracking-wide text-muted-foreground">
                  {GROUP_LABEL[group]}
                </p>
              ) : null}
              {movable ? (
                <button
                  type="button"
                  title={isPinned ? 'Unpin (or type /unpin)' : 'Pin to the top (or type /pin)'}
                  onClick={() =>
                    onArrange(
                      arrangePins(
                        pinned,
                        thread.id,
                        isPinned ? { pin: false } : { pin: true, before: null },
                      ),
                    )
                  }
                  className="absolute bottom-1 right-1 z-10 rounded bg-card px-1.5 text-[11px] text-muted-foreground opacity-0 hover:text-primary focus:opacity-100 group-hover/row:opacity-100"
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
                  'block w-full border-l-2 px-3 py-1.5 text-left hover:bg-accent/50',
                  picked ? 'border-primary bg-accent' : 'border-transparent',
                  over === thread.id && dragged !== thread.id ? 'border-t border-t-primary' : '',
                )}
                style={depth > 0 ? { paddingLeft: `${0.75 + Math.min(depth, 4)}rem` } : undefined}
              >
                <span className="flex items-baseline gap-2">
                  {mark ? (
                    <span className={mark.tone} title={mark.says}>
                      <span aria-hidden="true">{mark.shape}</span>
                      <span className="sr-only">{mark.says}</span>
                    </span>
                  ) : null}
                  <span aria-hidden="true" className={GLYPH[thread.state].tone}>
                    {GLYPH[thread.state].shape}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {thread.owner === 'mycroft' ? (
                      <span className="mr-1 text-primary" title="One of Mycroft's own threads">
                        ◆
                      </span>
                    ) : null}
                    {thread.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {elapsed(thread.activeAt, now)}
                  </span>
                </span>
                <span className="block truncate pl-5 text-[11px] text-muted-foreground">
                  {thread.blocked ??
                    thread.needs[0]?.reason ??
                    (thread.nudge?.source === 'session'
                      ? `suggests a new thread: ${thread.nudge.title}`
                      : null) ??
                    busy[0]?.line ??
                    thread.project ??
                    (thread.owner === 'mycroft' ? 'what Mycroft did by itself' : 'no project yet')}
                  {busy.length > 1 ? ` (+${busy.length - 1})` : ''}
                  {thread.queued > 0 ? ` · ${thread.queued} queued` : ''}
                </span>
                {runsOn(thread) ? (
                  <span className="block truncate pl-5 text-[11px] text-muted-foreground/80">
                    {runsOn(thread)}
                  </span>
                ) : null}
                {busy[0]?.command ? (
                  <span className="block truncate pl-5 text-[11px] text-success">
                    › {busy[0].command}
                  </span>
                ) : null}
              </button>
              <SubRows branches={under.get(thread.id) ?? []} depth={showDepth} now={now} />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Line({ item, general }: { item: TranscriptItem; general: boolean }) {
  const time = new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (item.kind === 'lifecycle')
    return (
      <li className="py-0.5 text-[11px] text-muted-foreground">
        — {item.text} · {time}
      </li>
    );
  if (item.kind === 'prompt' || item.kind === 'note' || item.kind === 'later') {
    const mark = item.kind === 'prompt' ? '›' : item.kind === 'note' ? '#' : '~';
    const label = item.kind === 'note' ? 'note' : item.kind === 'later' ? 'queued' : null;
    return (
      <li className="flex gap-2 pt-3">
        <span aria-hidden="true" className="text-primary">
          {mark}
        </span>
        <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-primary">
          {label ? (
            <span className="mr-2 text-[11px] uppercase text-muted-foreground">{label}</span>
          ) : null}
          {item.text}
          {general && item.who ? (
            <span className="ml-2 text-[11px] text-muted-foreground">→ {item.who}</span>
          ) : null}
        </p>
        <span className="shrink-0 text-[11px] text-muted-foreground">{time}</span>
      </li>
    );
  }
  if (item.kind === 'mycroft')
    return <li className="pl-4 text-xs text-muted-foreground">↳ {item.text}</li>;
  const who =
    item.kind === 'sent'
      ? `to ${item.who ?? 'mycroft'}`
      : item.kind === 'received'
        ? `from ${item.who ?? 'mycroft'}`
        : item.kind === 'report'
          ? `${item.who ?? 'session'} reported`
          : (item.who ?? 'session');
  return (
    <li className="pt-2">
      <p className="text-[11px] text-muted-foreground">
        {who} · {time}
      </p>
      <p className="whitespace-pre-wrap break-words">{item.text}</p>
    </li>
  );
}

function Pane({
  threadId,
  now,
  threads,
  onPick,
}: {
  threadId: number | null;
  now: Date;
  threads: ThreadCard[];
  onPick: (id: number) => void;
}) {
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', threadId ?? 'general'],
    queryData: { query: threadId === null ? {} : { thread_id: threadId } },
  });
  const body = transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript) : null;
  const end = useRef<HTMLDivElement>(null);
  const count = body?.items.length ?? 0;
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const thread = body?.thread ?? null;
  return (
    <section className="flex min-w-0 flex-1 flex-col border-r last:border-r-0">
      <header className="border-b px-4 py-2">
        <div className="flex items-baseline gap-3">
          <h2 className="min-w-0 flex-1 truncate font-semibold">
            {threadId === null ? 'Mycroft' : (thread?.title ?? '…')}
          </h2>
          {thread ? (
            <span className={cn('shrink-0 text-xs', GLYPH[thread.state].tone)}>
              <span aria-hidden="true">{GLYPH[thread.state].shape}</span>{' '}
              {STATE_LABEL[thread.state]}
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {threadId === null
            ? 'the general line'
            : thread
              ? `${thread.project ?? 'no project yet'} · @${handle(thread.title)} · active ${elapsed(thread.activeAt, now)} ago`
              : ' '}
        </p>
        {thread?.parent_id != null && thread.relation ? (
          <p className="truncate text-xs">
            <span className={SPLIT_MARK[thread.relation].tone} aria-hidden="true">
              {SPLIT_MARK[thread.relation].shape}
            </span>{' '}
            <span className="text-muted-foreground">
              {thread.relation === 'blocking' ? 'split out of, and waited on by,' : 'an aside from'}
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
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        {transcript.isPending ? (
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
          <ol>
            {body.items.map((item) => (
              <Line key={item.key} item={item} general={threadId === null} />
            ))}
          </ol>
        )}
        <div ref={end} />
      </div>
    </section>
  );
}

function Context({
  thread,
  threads,
  onPick,
}: {
  thread: ThreadCard | null;
  threads: ThreadCard[];
  onPick: (id: number) => void;
}) {
  const split = thread ? threads.filter((t) => t.parent_id === thread.id) : [];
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
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l bg-card p-3 text-xs lg:block">
      {thread ? (
        <div className="mb-4 space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Project</p>
            <p>{thread.project ?? 'None yet: say /project and a name'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Model</p>
            <p>{thread.model ?? 'The default: say /model and a name'}</p>
          </div>
          {list(
            'Waits on',
            waitsOn.some((t) => t.state !== 'done') ? 'text-primary' : 'text-muted-foreground',
            waitsOn,
          )}
          {list('Asides from it', 'text-muted-foreground', asides)}
          {thread.blocked ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-warning">Waiting on you</p>
              <p>{thread.blocked}</p>
            </div>
          ) : null}
          {thread.needs.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-warning">Needs you</p>
              <ul className="space-y-1">
                {thread.needs.map((need) => (
                  <li key={need.key}>
                    {need.reason}
                    {need.detail ? (
                      <span className="block text-muted-foreground">{need.detail}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Link to="/sessions" className="underline">
                Answer on the board
              </Link>
            </div>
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
                    in {conflict.repo},{' '}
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
            {thread.workers.length === 0 ? (
              <p className="text-muted-foreground">None yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {thread.workers.map((worker) => (
                  <li key={worker.session_id}>
                    <Link to={`/sessions/${worker.session_id}`} className="underline">
                      {worker.title}
                    </Link>{' '}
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
                    <span className="block break-all text-muted-foreground">{worker.cwd}</span>
                    {worker.needsNote ? (
                      <span className="block text-warning">{worker.needsNote}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {thread.queued > 0 ? (
            <p>
              {thread.queued} queued.{' '}
              <span className="text-muted-foreground">/go sends the oldest.</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Keys</p>
      <dl className="mt-1 space-y-1">
        {HELP.map(([keys, does]) => (
          <div key={keys}>
            <dt className="inline text-foreground">{keys}</dt>{' '}
            <dd className="inline text-muted-foreground">{does}</dd>
          </div>
        ))}
      </dl>
    </aside>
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
  const target = targetOf(selection);

  const overview = threadApi.overview.useQuery({ queryKey: [...KEY, 'overview'] });
  // Mycroft's own threads are listed only when asked for.
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const listed = useMemo(
    () =>
      overview.data?.status === 200
        ? listThreads(
            (overview.data.body.threads as ThreadCard[]).filter(
              (t) => showOwn || t.owner !== 'mycroft',
            ),
          )
        : [],
    [overview.data, showOwn],
  );
  const threads = useMemo(() => listed.map((row) => row.thread), [listed]);
  // Opened up past threads, the list also shows what is working under each one.
  const depth = operator.settings.threadDepth;
  const graph = threadApi.tree.useQuery({
    queryKey: [...KEY, 'tree'],
    enabled: depth !== 'threads',
  });
  const under = useMemo(() => {
    const map = new Map<number, Branch[]>();
    if (depth === 'threads' || graph.data?.status !== 200) return map;
    const walk = (branch: Branch) => {
      if (branch.node.kind !== 'thread') return;
      map.set(
        Number(branch.node.id.slice(1)),
        branch.children.filter((c) => c.node.kind !== 'thread'),
      );
      for (const child of branch.children) walk(child);
    };
    for (const root of foldTree(graph.data.body as ThreadTree, showOwn, 'commands')) walk(root);
    return map;
  }, [graph.data, depth, showOwn]);
  const focused = threads.find((t) => t.id === target) ?? null;

  // The prompt's history is the history of where it is aimed.
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', target ?? 'general'],
    queryData: { query: target === null ? {} : { thread_id: target } },
  });
  const history =
    transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript).history : [];

  const [text, setText] = useState(() => readDraft(target));
  // How far back in the history the box is showing; 0 is the unsent line.
  const [back, setBack] = useState(0);
  const [status, setStatus] = useState<ThreadSaid | null>(null);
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
  // A change of aim brings that thread's unsent line with it.
  useEffect(() => {
    setText(readDraft(target));
    setBack(0);
    focusPrompt();
  }, [target, focusPrompt]);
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

  const say = threadApi.say.useMutation({
    onSuccess: (result) => {
      const answer = result.body as ThreadSaid;
      setStatus(answer);
      void queryClient.invalidateQueries({ queryKey: [...KEY] });
      // A line Mycroft could not act on stays in the box to be put right.
      if (answer.did === 'error') return;
      writeDraft(target, '');
      setText('');
      setBack(0);
      if (answer.did === 'focus' && answer.thread_id !== null) select([answer.thread_id]);
    },
    onError: () =>
      setStatus({
        did: 'error',
        thread_id: target,
        message: 'Mycroft did not answer. The line is still in the box.',
      }),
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

  const submit = () => {
    if (text.trim() === '' || say.isPending) return;
    say.mutate({ body: { text, thread_id: target } });
  };

  const onKeys = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
      return;
    }
    // By the key's place on the keyboard: on a Mac, Alt N types a mark, not an n.
    if (event.altKey && event.code === 'KeyN') {
      const first = needsYou(threads)[0];
      if (first) {
        event.preventDefault();
        select([first.thread.id]);
      }
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const next = step(
        threads.map((t) => t.id),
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

  const waits = needsYou(threads);
  const waiting = threads.filter((t) => t.state === 'needs_you').length;
  const running = threads.filter((t) => t.state === 'running').length;
  const aim =
    target !== null
      ? (focused?.title ?? `thread ${target}`)
      : selection.length > 1
        ? `mycroft (${selection.length} threads open)`
        : 'mycroft';

  return (
    <div className="flex h-dvh flex-col bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="font-semibold">mycroft</span>
        <span className={waiting > 0 ? 'text-warning' : 'text-muted-foreground'}>
          {waiting} need{waiting === 1 ? 's' : ''} you
        </span>
        <span className="text-muted-foreground">{running} running</span>
        <span className="ml-auto flex gap-4 text-muted-foreground">
          <DepthControl
            depth={depth}
            onChange={(level) => void operator.save({ threadDepth: level })}
          />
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
      {waits.length > 0 ? (
        <nav
          aria-label="Needs you"
          className="flex items-baseline gap-2 overflow-x-auto border-b bg-card px-4 py-1 text-xs"
        >
          <span className="shrink-0 text-warning">Needs you</span>
          {waits.map(({ thread, reason, since }) => (
            <button
              key={thread.id}
              type="button"
              onClick={() => select([thread.id])}
              title={reason}
              className={cn(
                'flex max-w-md shrink-0 items-baseline gap-2 rounded border px-2 py-0.5 text-left hover:border-warning',
                selection.includes(thread.id) ? 'border-warning' : 'border-border',
              )}
            >
              <span className="shrink-0 font-semibold">{thread.title}</span>
              <span className="min-w-0 truncate text-muted-foreground">{reason}</span>
              <span className="shrink-0 text-muted-foreground">{elapsed(since, now)}</span>
            </button>
          ))}
          <span className="ml-auto shrink-0 text-muted-foreground">
            Alt N goes to the longest wait
          </span>
        </nav>
      ) : null}
      <div className="flex min-h-0 flex-1">
        <Rail
          {...(canSay
            ? { onArrange: (pinned: number[]) => arrange.mutate({ body: { pinned } }) }
            : {})}
          under={under}
          showDepth={depth}
          threads={listed}
          selection={selection}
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
        <main className="flex min-w-0 flex-1">
          {selection.length === 0 ? (
            <Pane threadId={null} now={now} threads={threads} onPick={(id) => select([id])} />
          ) : (
            selection.map((id) => (
              <Pane
                key={id}
                threadId={id}
                now={now}
                threads={threads}
                onPick={(to) => select([to])}
              />
            ))
          )}
        </main>
        <Context thread={focused} threads={threads} onPick={(id) => select([id])} />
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
          {say.isPending ? '…' : status ? `↳ ${status.message}` : ''}
        </p>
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
            rows={Math.min(8, Math.max(1, text.split('\n').length))}
            value={text}
            onChange={type}
            disabled={!canSay}
            placeholder={
              canSay
                ? target === null
                  ? 'What do you want done? A plain line starts a new thread.'
                  : focused?.state === 'done'
                    ? 'This thread is closed. /reopen opens it again; Alt ↑ ↓ moves to another.'
                    : 'Say something to this thread.'
                : 'You are not allowed to type here.'
            }
          />
        </div>
      </footer>
    </div>
  );
}
