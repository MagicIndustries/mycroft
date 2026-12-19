import { useMemo } from 'react';
import type { ThreadTree as Tree } from '@app/shared/thread/threadConsole.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { useNow } from '../agentSession/sessionDisplay.js';
import { useOperatorSettings } from '../setting/useOperatorSettings.js';
import { ThreadCardView } from './ThreadCards.js';
import { threadApi } from './thread.api.js';
import { foldTree } from './treeModel.js';

// The work as a map of cards: every thread a card, the threads that split out
// of it nested beneath, the session working for each inside its card, and that
// session's sub-agents inside the session. It is the detailed picture; the
// console's list on the left is only threads. Shown on its own screen
// (ThreadTree) and as a view of the console's general line.

const KEY = ['threads', 'tree'] as const;
const KEYS = [[...KEY]];
const EVENTS = ['agentSession.changed', 'thread.changed'];

/** The tree as the server gives it, kept live; null until it has loaded or when it cannot be. */
export function useThreadTree() {
  useLiveInvalidate(null, EVENTS, KEYS);
  const tree = threadApi.tree.useQuery({ queryKey: [...KEY] });
  return {
    pending: tree.isPending,
    body: tree.data?.status === 200 ? (tree.data.body as Tree) : null,
  };
}

export function ThreadMap() {
  const now = useNow();
  const { pending, body } = useThreadTree();
  const operator = useOperatorSettings();
  const showOwn = operator.settings.showMycroftThreads;
  const depth = operator.settings.threadDepth;
  // Everything is folded in; each card decides how much of it to open up.
  const roots = useMemo(() => (body ? foldTree(body, showOwn, 'commands') : []), [body, showOwn]);
  const mine = roots.filter((r) => r.node.owner !== 'mycroft');
  const own = roots.filter((r) => r.node.owner === 'mycroft');
  if (pending) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (body === null)
    return <p className="text-xs text-muted-foreground">The threads could not be loaded.</p>;
  if (roots.length === 0) return <p className="text-xs text-muted-foreground">No threads yet.</p>;
  return (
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
  );
}
