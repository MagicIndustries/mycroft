import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type {
  ThreadCard,
  ThreadDepth,
  ThreadTree as Tree,
  TreeCommands,
  TreeNode,
} from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { elapsed, useNow } from '../agentSession/sessionDisplay.js';
import { STATE_LABEL } from './consoleModel.js';
import { DepthControl, GLYPH, OwnToggle, SPLIT_MARK, subMark } from './ThreadConsole.js';
import { foldTree, type Branch } from './treeModel.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { threadApi } from './thread.api.js';

// Every thread charted with what split out of it and what is working for it:
// the threads under the thread they came from, each thread's sessions under
// it, and each session's sub-agents under that. It is drawn from the same
// graph a spatial view will use later, and it redraws as things change.

const KEY = ['threads', 'tree'] as const;
const KEYS = [[...KEY]];
const EVENTS = ['agentSession.changed', 'thread.changed'];

const isThreadState = (state: string): state is ThreadCard['state'] => state in GLYPH;

function mark(node: TreeNode): { shape: string; tone: string; says: string } {
  if (node.kind === 'thread' && isThreadState(node.state))
    return { ...GLYPH[node.state], says: STATE_LABEL[node.state] };
  return { ...subMark(node), says: node.state };
}

/** The tool calls a session or sub-agent is known to have made, newest first. */
function Commands({ node }: { node: TreeNode }) {
  const commands = threadApi.treeCommands.useQuery({
    queryKey: [...KEY, 'commands', node.id, node.commands],
    queryData: { query: { node: node.id } },
  });
  const items = commands.data?.status === 200 ? (commands.data.body as TreeCommands).items : null;
  if (items === null)
    return (
      <p className="pl-6 text-[11px] text-muted-foreground">
        {commands.isPending ? 'Loading…' : 'Could not be loaded.'}
      </p>
    );
  return (
    <ol className="ml-[0.3rem] border-l border-dotted pl-4 text-[11px]">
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
          {item.failed ? <span className="shrink-0 text-warning">failed</span> : null}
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

function Row({ branch, now, depth }: { branch: Branch; now: Date; depth: ThreadDepth }) {
  const { node, via } = branch;
  const [open, setOpen] = useState(false);
  const glyph = mark(node);
  const split = via?.kind === 'split' && via.relation ? SPLIT_MARK[via.relation] : null;
  const id = Number(node.id.slice(1));
  const label =
    node.kind === 'thread' ? (
      <Link to={`/console?t=${id}`} className="font-semibold hover:underline">
        {node.label}
      </Link>
    ) : node.kind === 'session' ? (
      <Link to={`/sessions/${id}`} className="hover:underline">
        {node.label}
      </Link>
    ) : (
      <span>{node.label}</span>
    );
  return (
    <li>
      <p className="flex items-baseline gap-2 py-0.5">
        {split ? (
          <span className={split.tone} title={split.says}>
            <span aria-hidden="true">{split.shape}</span>
            <span className="sr-only">{split.says}</span>
          </span>
        ) : null}
        <span className={glyph.tone} title={glyph.says}>
          <span aria-hidden="true">{glyph.shape}</span>
          <span className="sr-only">{glyph.says}</span>
        </span>
        <span className="max-w-[45%] shrink-0 truncate">{label}</span>
        {node.owner === 'mycroft' ? (
          <span className="shrink-0 text-[11px] text-primary">mycroft's own</span>
        ) : null}
        <span className="min-w-0 truncate text-[11px] text-muted-foreground">
          {node.kind === 'thread'
            ? ''
            : `${node.kind === 'agent' ? 'sub-agent' : node.kind === 'action' ? 'done by Mycroft' : node.kind} · `}
          {node.meta ? `${node.meta} · ` : ''}
          {glyph.says.toLowerCase()}
          {split ? ` · ${split.says}` : ''}
          {' · '}
          {node.endedAt
            ? `ran ${elapsed(node.startedAt, new Date(node.endedAt))}`
            : `${elapsed(node.startedAt, now)} so far`}
          {branch.messaged.length > 0
            ? ` · ${node.owner === 'mycroft' ? 'worked for' : 'messaged'} ${branch.messaged.map((m) => `${m.label}${m.count > 1 ? ` ×${m.count}` : ''}`).join(', ')}`
            : ''}
        </span>
        {node.commands > 0 && depth !== 'commands' ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="shrink-0 text-[11px] text-primary hover:underline"
          >
            {open ? '▾' : '▸'} {node.commands}{' '}
            {node.owner === 'mycroft' ? 'done' : node.commands === 1 ? 'command' : 'commands'}
          </button>
        ) : null}
        {node.detail ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
            — {node.detail}
          </span>
        ) : null}
      </p>
      {open ? <Commands node={node} /> : null}
      {branch.children.length > 0 ? (
        <ul className={cn('ml-[0.3rem] border-l pl-4', node.kind !== 'thread' && 'border-dashed')}>
          {branch.children.map((child) => (
            <Row key={child.node.id} branch={child} now={now} depth={depth} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function ThreadTree() {
  const now = useNow();
  useLiveInvalidate(null, EVENTS, KEYS);
  const tree = threadApi.tree.useQuery({ queryKey: [...KEY] });
  const body = tree.data?.status === 200 ? (tree.data.body as Tree) : null;
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const depth = operator.settings.threadDepth;
  const roots = useMemo(() => (body ? foldTree(body, showOwn, depth) : []), [body, showOwn, depth]);
  const count = (kind: TreeNode['kind']) =>
    body?.nodes.filter((n) => n.kind === kind && (showOwn || n.owner !== 'mycroft')).length ?? 0;

  return (
    <div className="flex h-dvh flex-col bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="font-semibold">mycroft</span>
        <span className="text-muted-foreground">
          {count('thread')} threads · {count('session')} sessions · {count('agent')} sub-agents
        </span>
        <span className="ml-auto flex gap-4 text-muted-foreground">
          <DepthControl
            depth={depth}
            onChange={(level) => void operator.save({ threadDepth: level })}
          />
          <OwnToggle
            show={showOwn}
            onChange={(show) => void operator.save({ showMycroftThreads: show })}
          />
          <Link to="/console" className="hover:underline">
            Console
          </Link>
          <Link to="/sessions" className="hover:underline">
            Sessions
          </Link>
        </span>
      </header>
      <main className="min-h-0 flex-1 overflow-auto px-4 py-3">
        {tree.isPending ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : body === null ? (
          <p className="text-xs text-muted-foreground">The tree could not be loaded.</p>
        ) : roots.length === 0 ? (
          <p className="text-xs text-muted-foreground">No threads yet.</p>
        ) : (
          <ul className="space-y-2">
            {roots.map((root) => (
              <Row key={root.node.id} branch={root} now={now} depth={depth} />
            ))}
          </ul>
        )}
      </main>
      <footer className="border-t bg-card px-4 py-1.5 text-[11px] text-muted-foreground">
        <span className={SPLIT_MARK.blocking.tone}>{SPLIT_MARK.blocking.shape}</span> a split its
        parent waits on · <span>{SPLIT_MARK.aside.shape}</span> an aside · ▪ a session · ▫ a
        sub-agent · solid lines join threads, dashed lines join what works for them
      </footer>
    </div>
  );
}
