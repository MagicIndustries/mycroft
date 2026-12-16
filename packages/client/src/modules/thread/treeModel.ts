import type {
  ThreadDepth,
  ThreadTree,
  TreeLink,
  TreeNode,
} from '@app/shared/thread/threadConsole.js';

// Folds the flat graph of threads, sessions and sub-agents into the indented
// tree the history screen draws. Kept apart from the screen so it can be tested.

export interface Branch {
  node: TreeNode;
  /** The link that hangs it under its parent; null at the top. */
  via: TreeLink | null;
  children: Branch[];
  /** Other sessions this one has messaged, which is not a branch of the tree. */
  messaged: { label: string; count: number; node: TreeNode | null }[];
}

const NESTS = new Set<TreeLink['kind']>(['split', 'works_for', 'spawned', 'did', 'ran']);

// Which kinds of thing each depth opens up, on top of the one before it.
const SHOWN_AT: Record<ThreadDepth, TreeNode['kind'][]> = {
  threads: ['thread'],
  sessions: ['thread', 'session', 'action'],
  agents: ['thread', 'session', 'action', 'agent'],
  commands: ['thread', 'session', 'action', 'agent', 'command'],
};

/**
 * The tree, newest roots first. Under a thread come the threads split out of
 * it, oldest first, then its sessions. A node whose parent is not in the graph
 * stands at the top, and a loop in the links is cut where it would repeat.
 */
export function foldTree(
  all: ThreadTree,
  showOwn = true,
  depth: ThreadDepth = 'commands',
): Branch[] {
  // Mycroft's own threads, and every line to or from them, are left out unless asked for.
  const kinds = new Set(SHOWN_AT[depth]);
  const hidden = new Set(
    all.nodes
      .filter((n) => !kinds.has(n.kind) || (!showOwn && n.owner === 'mycroft'))
      .map((n) => n.id),
  );
  const tree: ThreadTree = {
    nodes: all.nodes.filter((n) => !hidden.has(n.id)),
    links: all.links.filter((l) => !hidden.has(l.from) && !hidden.has(l.to)),
  };
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const nesting = tree.links.filter((l) => NESTS.has(l.kind) && byId.has(l.from) && byId.has(l.to));
  const parentLink = new Map(nesting.map((l) => [l.to, l]));
  const at = (n: TreeNode) => new Date(n.startedAt).getTime();
  const order = { thread: 0, session: 1, action: 1, agent: 2, command: 3 } as const;

  const build = (node: TreeNode, via: TreeLink | null, seen: Set<string>): Branch => {
    const inside = new Set(seen).add(node.id);
    const children = nesting
      .filter((l) => l.from === node.id && !inside.has(l.to))
      .map((l) => build(byId.get(l.to) as TreeNode, l, inside))
      // Oldest first, except the things done and the tool calls, which read latest first.
      .sort(
        (a, b) =>
          order[a.node.kind] - order[b.node.kind] ||
          (a.node.kind === 'action' || a.node.kind === 'command'
            ? at(b.node) - at(a.node)
            : at(a.node) - at(b.node)),
      );
    const messaged = tree.links
      .filter((l) => (l.kind === 'messaged' || l.kind === 'acted_on') && l.from === node.id)
      .map((l) => ({
        label: byId.get(l.to)?.label ?? l.to,
        count: l.count,
        node: byId.get(l.to) ?? null,
      }));
    return { node, via, children, messaged };
  };
  return (
    tree.nodes
      // Only a thread stands at the top; anything else whose parent is not shown is left out.
      .filter((n) => !parentLink.has(n.id) && n.kind === 'thread')
      .sort((a, b) => at(b) - at(a))
      .map((n) => build(n, null, new Set()))
  );
}

export interface Tally {
  sessions: number;
  working: number;
  agents: number;
  agentsRunning: number;
  /** Tool calls known for its sessions and their sub-agents. */
  commands: number;
  /** Threads split out of it, at any depth. */
  threads: number;
  /** Sessions that have ended or been put to sleep. */
  over: number;
}

/** What is at work under one thread, counted from its branch; split threads count as threads, not into the rest. */
export function tally(branch: Branch): Tally {
  const sum: Tally = {
    sessions: 0,
    working: 0,
    agents: 0,
    agentsRunning: 0,
    commands: 0,
    threads: 0,
    over: 0,
  };
  const within = (b: Branch, own: boolean) => {
    for (const child of b.children) {
      const kind = child.node.kind;
      if (kind === 'thread') {
        sum.threads += 1;
        within(child, false);
        continue;
      }
      if (!own) continue;
      if (kind === 'session' && isOver(child.node)) {
        sum.over += 1;
        continue;
      }
      if (kind === 'session') {
        sum.sessions += 1;
        if (child.node.state === 'working') sum.working += 1;
        sum.commands += child.node.commands;
      } else if (kind === 'agent') {
        sum.agents += 1;
        if (child.node.state === 'running') sum.agentsRunning += 1;
        sum.commands += child.node.commands;
      }
      within(child, true);
    }
  };
  within(branch, true);
  return sum;
}

/** The children of a branch that are of one kind. */
export const ofKind = (branch: Branch, kind: TreeNode['kind']) =>
  branch.children.filter((c) => c.node.kind === kind);

/** A session that has ended or been put to sleep: its work is over for now. */
export const isOver = (node: TreeNode) => node.state === 'ended' || node.state === 'asleep';

// A display choice: how long after a session is over its card is still drawn,
// fading. It matches the fade in index.css, with room for the news to arrive.
export const FADE_MS = 8_000;

/** Whether a session that is over, or a thread that is closed, finished recently enough to be shown leaving. */
export const leaving = (node: TreeNode, now: number) =>
  (isOver(node) || (node.kind === 'thread' && node.state === 'done')) &&
  node.endedAt !== null &&
  now - new Date(node.endedAt).getTime() < FADE_MS;

/** Whether anything under a closed thread is still open, so its place in the tree has to be kept. */
export const hasOpenThreads = (branch: Branch): boolean =>
  branch.children.some(
    (c) => c.node.kind === 'thread' && (c.node.state !== 'done' || hasOpenThreads(c)),
  );
