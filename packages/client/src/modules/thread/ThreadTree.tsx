import { Link } from 'react-router';
import type { TreeNode } from '@app/shared/thread/threadConsole.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { DepthControl, OwnToggle } from './ThreadConsole.js';
import { ThreadMap, useThreadTree } from './ThreadMap.js';

// The work as it takes shape: every thread as a card, the threads that split
// out of it nested beneath, the session working for each inside its card, and
// that session's sub-agents inside the session. A card appears as the thing
// starts and changes as it works. It is drawn from the same graph a spatial
// view will use later.

const KEY = ['threads', 'tree'] as const;
const _KEYS = [[...KEY]];
const _EVENTS = ['agentSession.changed', 'thread.changed'];

export function ThreadTree() {
  const { body } = useThreadTree();
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const depth = operator.settings.threadDepth;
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
        <ThreadMap />
      </main>
      <footer className="border-t bg-card px-4 py-1.5 text-[11px] text-muted-foreground">
        A card is a thread; cards beneath it split out of it (↳ it waits on them, ⤷ asides). ▪ a
        session working for it · ▫ a sub-agent that session started · counts open the record behind
        them
      </footer>
    </div>
  );
}
