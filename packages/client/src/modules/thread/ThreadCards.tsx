import { useState } from 'react';
import { Link } from 'react-router';
import type {
  ThreadCard as Card,
  ThreadDepth,
  TreeCommands,
  TreeNode,
} from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { elapsed } from '../agentSession/sessionDisplay.js';
import { STATE_LABEL } from './consoleModel.js';
import { PurposeMark } from './PurposeMark.js';
import { threadApi } from './thread.api.js';
import { hasOpenThreads, isOver, leaving, ofKind, tally, type Branch } from './treeModel.js';

// Threads as cards that grow as the work does. A thread is a card; the session
// working for it is a card inside it; that session's sub-agents are chips
// inside the session; a thread that split out of it is its own card, nested
// beneath. A card that has just appeared draws the eye once. What is shown is
// the shape of the work and what each part is doing now. The line-by-line
// record (every message carried, every tool call) is kept for looking back and
// stays behind a count unless it is asked for.

const KEY = ['threads', 'tree'] as const;

// A display choice: how many of the threads one of Mycroft's own threads last worked for are listed on its card.
const SET_OFF_SHOWN = 6;

type Tone = { bar: string; text: string; label: string; live: boolean };

const THREAD_TONE: Record<Card['state'], Omit<Tone, 'label'>> = {
  needs_you: { bar: 'border-l-warning', text: 'text-warning', live: false },
  stuck: { bar: 'border-l-destructive', text: 'text-destructive', live: false },
  running: { bar: 'border-l-success', text: 'text-success', live: true },
  waiting: { bar: 'border-l-primary/50', text: 'text-primary', live: false },
  idle: { bar: 'border-l-primary/50', text: 'text-primary', live: false },
  unstarted: { bar: 'border-l-border', text: 'text-muted-foreground', live: false },
  stale: { bar: 'border-l-border', text: 'text-muted-foreground', live: false },
  done: { bar: 'border-l-border', text: 'text-muted-foreground', live: false },
};
const THREAD_ICON: Record<Card['state'], string> = {
  needs_you: '!',
  stuck: '⚠',
  running: '●',
  waiting: '◔',
  idle: '○',
  unstarted: '·',
  stale: '◌',
  done: '✓',
};

function toneOf(node: TreeNode): Tone & { icon: string } {
  if (node.kind === 'thread' && node.state in THREAD_TONE) {
    const state = node.state as Card['state'];
    return { ...THREAD_TONE[state], label: STATE_LABEL[state], icon: THREAD_ICON[state] };
  }
  const live = node.state === 'working' || node.state === 'running';
  const failed = node.state === 'failed';
  return {
    bar: failed ? 'border-l-warning' : live ? 'border-l-success' : 'border-l-border',
    text: failed ? 'text-warning' : live ? 'text-success' : 'text-muted-foreground',
    label: node.state,
    live,
    icon: node.kind === 'session' ? '▪' : node.kind === 'agent' ? '▫' : '›',
  };
}

const SPLIT = {
  blocking: { shape: '↳', tone: 'text-primary', says: 'its parent waits on it' },
  aside: { shape: '⤷', tone: 'text-muted-foreground', says: 'an aside from its parent' },
} as const;

function Chip({
  children,
  tone,
  title,
}: {
  children: React.ReactNode;
  tone?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-sm bg-secondary px-1.5 py-px text-[11px]',
        tone ?? 'text-muted-foreground',
      )}
    >
      {children}
    </span>
  );
}

/** The latest tool calls of a session or sub-agent, or the latest things Mycroft did in one of its threads. */
function Record({ node }: { node: TreeNode }) {
  const record = threadApi.treeCommands.useQuery({
    queryKey: [...KEY, 'commands', node.id, node.commands],
    queryData: { query: { node: node.id } },
  });
  const items = record.data?.status === 200 ? (record.data.body as TreeCommands).items : null;
  if (items === null)
    return (
      <p className="text-[11px] text-muted-foreground">
        {record.isPending ? 'Loading…' : 'Could not be loaded.'}
      </p>
    );
  return (
    <ol className="max-h-56 overflow-y-auto border-l border-dotted pl-2 text-[11px]">
      {items.map((item) => (
        <li key={item.key} className="flex items-baseline gap-2 py-px">
          <span className="shrink-0 text-muted-foreground">
            {new Date(item.at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
          <span className={cn('shrink-0', item.failed ? 'text-warning' : 'text-foreground')}>
            {item.name}
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground" title={item.summary}>
            {item.summary}
          </span>
        </li>
      ))}
      {items.length < node.commands ? (
        <li className="text-muted-foreground">
          the latest {items.length} of {node.commands}
        </li>
      ) : null}
    </ol>
  );
}

/** A count that opens the record behind it. */
function RecordChip({ node, word }: { node: TreeNode; word: string }) {
  const [open, setOpen] = useState(false);
  if (node.commands === 0) return null;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-secondary px-1.5 py-px text-[11px] text-muted-foreground hover:text-primary"
      >
        {open ? '▾' : '▸'} {node.commands} {word}
      </button>
      {open ? (
        <div className="basis-full">
          <Record node={node} />
        </div>
      ) : null}
    </>
  );
}

function AgentChip({ branch, depth }: { branch: Branch; depth: ThreadDepth }) {
  const { node } = branch;
  const tone = toneOf(node);
  const now = ofKind(branch, 'command')[0];
  return (
    <li className="beat-in min-w-0 rounded-sm border border-border bg-background px-1.5 py-1">
      <p className="flex items-baseline gap-1.5 text-[11px]">
        <span
          className={cn(tone.text, tone.live && 'animate-pulse')}
          title={`sub-agent, ${tone.label}`}
        >
          {tone.icon}
        </span>
        <span className="min-w-0 truncate" title={node.label}>
          {node.label}
        </span>
        <PurposeMark purpose={node.purpose} agent />
        <span className={cn('shrink-0', tone.text)}>{tone.label}</span>
      </p>
      {tone.live && now ? (
        <p className="truncate pl-4 text-[11px] text-success" title={now.node.label}>
          › {now.node.label}
        </p>
      ) : null}
      {depth === 'commands' ? (
        <div className="flex flex-wrap gap-1 pl-4 pt-0.5">
          <RecordChip node={node} word={node.commands === 1 ? 'command' : 'commands'} />
        </div>
      ) : null}
    </li>
  );
}

export function SessionCard({
  branch,
  depth,
  now,
  compact = false,
}: {
  branch: Branch;
  depth: ThreadDepth;
  now: Date;
  compact?: boolean;
}) {
  const { node } = branch;
  const tone = toneOf(node);
  const agents = ofKind(branch, 'agent');
  const running = agents.filter((a) => a.node.state === 'running').length;
  const doing = ofKind(branch, 'command')[0];
  // A session whose work is over is drawn only while it leaves.
  const over = isOver(node);
  if (over && !leaving(node, Date.now())) return null;
  return (
    <li
      className={cn(
        over ? 'fade-away' : 'beat-in',
        'min-w-0 rounded border border-border border-l-2 bg-background',
        tone.bar,
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5',
      )}
    >
      <p className="flex items-baseline gap-1.5 text-xs">
        <span
          className={cn(tone.text, tone.live && 'animate-pulse')}
          title={`session, ${tone.label}`}
        >
          {tone.icon}
        </span>
        {/* Wherever a session is shown, its name opens what it has said and done. */}
        <Link
          to={`/sessions/${node.id.slice(1)}`}
          className="min-w-0 flex-1 truncate hover:underline"
          title={`${node.label}: open this session's log`}
        >
          {node.label}
        </Link>
        <PurposeMark purpose={node.purpose} agent className="text-[11px]" />
        <span className={cn('shrink-0 text-[11px]', tone.text)}>{tone.label}</span>
      </p>
      {tone.live && doing ? (
        <p className="truncate pl-4 text-[11px] text-success" title={doing.node.label}>
          › {doing.node.label}
        </p>
      ) : node.detail && !compact ? (
        <p className="line-clamp-2 pl-4 text-[11px] text-muted-foreground">{node.detail}</p>
      ) : null}
      <p className="flex flex-wrap items-center gap-1 pl-4 pt-1">
        {(node.meta ?? '')
          .split(' · ')
          .filter(Boolean)
          .map((part) => (
            <Chip key={part}>{part}</Chip>
          ))}
        {!compact ? (
          <Chip>
            {node.endedAt
              ? `ran ${elapsed(node.startedAt, new Date(node.endedAt))}`
              : elapsed(node.startedAt, now)}
          </Chip>
        ) : null}
        {agents.length > 0 && depth === 'sessions' ? (
          <Chip tone={running > 0 ? 'text-success' : undefined}>
            ▫ {agents.length} sub-agent{agents.length === 1 ? '' : 's'}
            {running > 0 ? `, ${running} running` : ''}
          </Chip>
        ) : null}
        {!compact ? (
          <RecordChip node={node} word={node.commands === 1 ? 'command' : 'commands'} />
        ) : null}
      </p>
      {agents.length > 0 && depth !== 'sessions' ? (
        <ul className={cn('mt-1 grid gap-1 pl-4', compact ? '' : 'sm:grid-cols-2')}>
          {agents.map((agent) => (
            <AgentChip key={agent.node.id} branch={agent} depth={depth} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** One of Mycroft's own threads: what kinds of thing it has done, and the last of them. */
function OwnBody({ branch }: { branch: Branch }) {
  const actions = ofKind(branch, 'action');
  const kinds = new Map<string, number>();
  for (const a of actions)
    kinds.set(a.node.detail ?? 'other', (kinds.get(a.node.detail ?? 'other') ?? 0) + 1);
  const WORD: Record<string, string> = {
    check_draft: 'drafts looked at',
    title_thread: 'threads named',
    start_session: 'sessions started',
    close_session: 'sessions put to sleep',
    deliver_message: 'messages carried',
    tell_thread: 'sessions told',
    split_thread: 'threads split',
    close_thread: 'threads closed',
    bring_repo: 'repos brought in',
    route_model: 'models chosen',
    other: 'other',
  };
  const last = actions[0];
  // What it set off: the threads its latest work was for, newest first, once each.
  const setOff: TreeNode[] = [];
  for (const action of actions)
    for (const m of action.messaged)
      if (m.node && !setOff.some((n) => n.id === m.node?.id)) setOff.push(m.node);
  return (
    <>
      {last ? (
        // Keyed by the last thing done, so the line draws the eye each time it does something new.
        <p
          key={last.node.id}
          className="beat-in line-clamp-2 rounded-sm text-[11px] text-muted-foreground"
        >
          <span className="text-primary">●</span> {last.node.label}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">Nothing done yet.</p>
      )}
      {setOff.length > 0 ? (
        <ul className="mt-1 space-y-0.5 border-l border-primary/30 pl-2">
          {setOff.slice(0, SET_OFF_SHOWN).map((thread) => {
            const tone = toneOf(thread);
            return (
              <li key={thread.id} className="beat-in flex items-baseline gap-1.5 text-[11px]">
                <span className={cn(tone.text, tone.live && 'animate-pulse')} title={tone.label}>
                  {tone.icon}
                </span>
                <Link
                  to={`/console?t=${thread.id.slice(1)}`}
                  className="min-w-0 truncate hover:underline"
                >
                  {thread.label}
                </Link>
                <span className={cn('shrink-0', tone.text)}>{tone.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="flex flex-wrap items-center gap-1 pt-1">
        {[...kinds].map(([kind, n]) => (
          <Chip key={kind}>
            {n} {WORD[kind] ?? kind}
          </Chip>
        ))}
        {branch.messaged.length > 0 ? (
          <Chip title={branch.messaged.map((m) => `${m.label} ×${m.count}`).join(', ')}>
            for {branch.messaged.length} thread{branch.messaged.length === 1 ? '' : 's'}
          </Chip>
        ) : null}
        <RecordChip node={branch.node} word="in its record" />
      </p>
    </>
  );
}

export function ThreadCardView({
  branch,
  depth,
  now,
}: {
  branch: Branch;
  depth: ThreadDepth;
  now: Date;
}) {
  const { node, via } = branch;
  const tone = toneOf(node);
  const split = via?.kind === 'split' && via.relation ? SPLIT[via.relation] : null;
  const own = node.owner === 'mycroft';
  const sessions = ofKind(branch, 'session');
  const children = ofKind(branch, 'thread');
  const sum = tally(branch);
  // A closed thread leaves the view: it fades, then only keeps a line for itself
  // when something that split out of it is still open.
  const closed = node.state === 'done';
  const going = closed && leaving(node, Date.now());
  if (closed && !going) {
    if (!hasOpenThreads(branch)) return null;
    return (
      <li className="min-w-0">
        <p className="truncate text-[11px] text-muted-foreground">
          ✓ {node.label} <span className="opacity-70">(closed)</span>
        </p>
        <ul className="ml-4 mt-1 space-y-2 border-l border-primary/30 pl-3">
          {children.map((child) => (
            <ThreadCardView key={child.node.id} branch={child} depth={depth} now={now} />
          ))}
        </ul>
      </li>
    );
  }
  return (
    <li className="min-w-0">
      <article
        className={cn(
          going ? 'fade-away' : 'beat-in',
          'rounded-md border border-border border-l-4 bg-card px-3 py-2',
          tone.bar,
        )}
      >
        <header className="flex items-baseline gap-2">
          {split ? (
            <span className={split.tone} title={split.says}>
              <span aria-hidden="true">{split.shape}</span>
              <span className="sr-only">{split.says}</span>
            </span>
          ) : null}
          <span className={cn(tone.text, tone.live && 'animate-pulse')} aria-hidden="true">
            {own ? '◆' : tone.icon}
          </span>
          <Link
            to={`/console?t=${node.id.slice(1)}`}
            className="min-w-0 flex-1 truncate font-semibold hover:underline"
            title={node.label}
          >
            {node.label}
          </Link>
          <PurposeMark purpose={node.purpose} className="text-[11px]" />
          <span className={cn('shrink-0 text-[11px]', own ? 'text-primary' : tone.text)}>
            {own ? 'System' : tone.label}
          </span>
        </header>
        {own ? (
          <OwnBody branch={branch} />
        ) : (
          <>
            {node.detail && node.detail !== node.meta ? (
              <p
                className={cn(
                  'line-clamp-2 text-[11px]',
                  node.state === 'needs_you' ? 'text-warning' : 'text-muted-foreground',
                )}
              >
                {node.detail}
              </p>
            ) : null}
            <p className="flex flex-wrap items-center gap-1 pt-1">
              {split ? <Chip tone={split.tone}>{split.says}</Chip> : null}
              {(node.meta ?? '')
                .split(' · ')
                .filter(Boolean)
                .map((part) => (
                  <Chip key={part}>{part}</Chip>
                ))}
              <Chip>
                {node.endedAt
                  ? `ran ${elapsed(node.startedAt, new Date(node.endedAt))}`
                  : `${elapsed(node.startedAt, now)} old`}
              </Chip>
              {sum.threads > 0 ? <Chip tone="text-primary">⑂ {sum.threads} split out</Chip> : null}
              {depth === 'threads' && sum.sessions > 0 ? (
                <Chip tone={sum.working > 0 ? 'text-success' : undefined}>
                  ▪ {sum.sessions} session{sum.sessions === 1 ? '' : 's'}
                  {sum.working > 0 ? `, ${sum.working} working` : ''}
                </Chip>
              ) : null}
              {sum.over > 0 ? (
                <Chip title="Sessions that finished and were ended or put to sleep. One asleep is woken by the next thing sent to it.">
                  ▪ {sum.over} asleep or ended
                </Chip>
              ) : null}
              {depth === 'threads' && sum.agents > 0 ? (
                <Chip tone={sum.agentsRunning > 0 ? 'text-success' : undefined}>
                  ▫ {sum.agents} sub-agent{sum.agents === 1 ? '' : 's'}
                </Chip>
              ) : null}
              {branch.messaged.map((m) => (
                <Chip key={m.label} title={`Its sessions sent ${m.count} to ${m.label}`}>
                  → {m.label}
                  {m.count > 1 ? ` ×${m.count}` : ''}
                </Chip>
              ))}
            </p>
            {depth !== 'threads' && sessions.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {sessions.map((session) => (
                  <SessionCard key={session.node.id} branch={session} depth={depth} now={now} />
                ))}
              </ul>
            ) : null}
          </>
        )}
      </article>
      {children.length > 0 ? (
        <ul className="ml-4 mt-2 space-y-2 border-l border-primary/30 pl-3">
          {children.map((child) => (
            <ThreadCardView key={child.node.id} branch={child} depth={depth} now={now} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
