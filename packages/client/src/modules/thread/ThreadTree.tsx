import { useMemo } from 'react';
import { Link } from 'react-router';
import type { ThreadTree as Tree, TreeNode } from '@app/shared/thread/threadConsole.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { useNow } from '../agentSession/sessionDisplay.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { DepthControl, OwnToggle } from './ThreadConsole.js';
import { ThreadCardView } from './ThreadCards.js';
import { threadApi } from './thread.api.js';
import { foldTree } from './treeModel.js';

// The work as it takes shape: every thread as a card, the threads that split
// out of it nested beneath, the session working for each inside its card, and
// that session's sub-agents inside the session. A card appears as the thing
// starts and changes as it works. It is drawn from the same graph a spatial
// view will use later.

const KEY = ['threads', 'tree'] as const;
const KEYS = [[...KEY]];
const EVENTS = ['agentSession.changed', 'thread.changed'];

export function ThreadTree() {
  const now = useNow();
  useLiveInvalidate(null, EVENTS, KEYS);
  const tree = threadApi.tree.useQuery({ queryKey: [...KEY] });
  const body = tree.data?.status === 200 ? (tree.data.body as Tree) : null;
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const depth = operator.settings.threadDepth;
  // Everything is folded in; each card decides how much of it to open up.
  const roots = useMemo(() => (body ? foldTree(body, showOwn, 'commands') : []), [body, showOwn]);
  const mine = roots.filter((r) => r.node.owner !== 'mycroft');
  const own = roots.filter((r) => r.node.owner === 'mycroft');
  const count = (kind: TreeNode['kind'], state?: string) =>
    body?.nodes.filter(
      (n) => n.kind === kind && n.owner !== 'mycroft' && (!state || n.state === state),
    ).length ?? 0;

  return (
    <div className="flex h-dvh flex-col bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="font-semibold">mycroft</span>
        <span className="text-muted-foreground">
          {count('thread')} threads · {count('session')} sessions
          {count('session', 'working') > 0 ? ` (${count('session', 'working')} working)` : ''} ·{' '}
          {count('agent')} sub-agents
          {count('agent', 'running') > 0 ? ` (${count('agent', 'running')} running)` : ''}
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
          <p className="text-xs text-muted-foreground">The threads could not be loaded.</p>
        ) : roots.length === 0 ? (
          <p className="text-xs text-muted-foreground">No threads yet.</p>
        ) : (
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
            <ul className="min-w-0 flex-1 space-y-3">
              {mine.map((root) => (
                <ThreadCardView key={root.node.id} branch={root} depth={depth} now={now} />
              ))}
            </ul>
            {own.length > 0 ? (
              <section className="shrink-0 xl:w-96">
                <h2 className="pb-1 text-[11px] uppercase tracking-wide text-muted-foreground">
                  Mycroft's own threads
                </h2>
                <ul className="space-y-2">
                  {own.map((root) => (
                    <ThreadCardView key={root.node.id} branch={root} depth={depth} now={now} />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </main>
      <footer className="border-t bg-card px-4 py-1.5 text-[11px] text-muted-foreground">
        A card is a thread; cards beneath it split out of it (↳ it waits on them, ⤷ asides). ▪ a
        session working for it · ▫ a sub-agent that session started · counts open the record behind
        them
      </footer>
    </div>
  );
}
