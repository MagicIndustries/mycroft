import { useMemo } from 'react';
import { Link } from 'react-router';
import type { ThreadCard, ThreadTree as Tree, TreeNode } from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { elapsed, useNow } from '../agentSession/sessionDisplay.js';
import { STATE_LABEL } from './consoleModel.js';
import { GLYPH, SPLIT_MARK } from './ThreadConsole.js';
import { foldTree, type Branch } from './treeModel.js';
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
  const live = node.state === 'working' || node.state === 'running';
  return {
    shape: node.kind === 'session' ? '▪' : '▫',
    tone: live ? 'text-success' : 'text-muted-foreground',
    says: node.state,
  };
}

function Row({ branch, now }: { branch: Branch; now: Date }) {
  const { node, via } = branch;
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
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {node.kind === 'thread' ? '' : `${node.kind === 'agent' ? 'sub-agent' : 'session'} · `}
          {glyph.says.toLowerCase()}
          {split ? ` · ${split.says}` : ''}
          {' · '}
          {node.endedAt
            ? `ran ${elapsed(node.startedAt, new Date(node.endedAt))}`
            : `${elapsed(node.startedAt, now)} so far`}
          {branch.messaged.length > 0
            ? ` · messaged ${branch.messaged.map((m) => `${m.label}${m.count > 1 ? ` ×${m.count}` : ''}`).join(', ')}`
            : ''}
        </span>
        {node.detail ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
            — {node.detail}
          </span>
        ) : null}
      </p>
      {branch.children.length > 0 ? (
        <ul className={cn('ml-[0.3rem] border-l pl-4', node.kind !== 'thread' && 'border-dashed')}>
          {branch.children.map((child) => (
            <Row key={child.node.id} branch={child} now={now} />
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
  const roots = useMemo(() => (body ? foldTree(body) : []), [body]);
  const count = (kind: TreeNode['kind']) => body?.nodes.filter((n) => n.kind === kind).length ?? 0;

  return (
    <div className="flex h-dvh flex-col bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="font-semibold">mycroft</span>
        <span className="text-muted-foreground">
          {count('thread')} threads · {count('session')} sessions · {count('agent')} sub-agents
        </span>
        <span className="ml-auto flex gap-4 text-muted-foreground">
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
              <Row key={root.node.id} branch={root} now={now} />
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
