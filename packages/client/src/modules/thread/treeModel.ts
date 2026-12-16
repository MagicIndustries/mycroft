import type { ThreadTree, TreeLink, TreeNode } from '@app/shared/thread/threadConsole.js';

// Folds the flat graph of threads, sessions and sub-agents into the indented
// tree the history screen draws. Kept apart from the screen so it can be tested.

export interface Branch {
  node: TreeNode;
  /** The link that hangs it under its parent; null at the top. */
  via: TreeLink | null;
  children: Branch[];
  /** Other sessions this one has messaged, which is not a branch of the tree. */
  messaged: { label: string; count: number }[];
}

const NESTS = new Set<TreeLink['kind']>(['split', 'works_for', 'spawned']);

/**
 * The tree, newest roots first. Under a thread come the threads split out of
 * it, oldest first, then its sessions. A node whose parent is not in the graph
 * stands at the top, and a loop in the links is cut where it would repeat.
 */
export function foldTree(all: ThreadTree, showOwn = true): Branch[] {
  // Mycroft's own threads, and every line to or from them, are left out unless asked for.
  const hidden = new Set(
    showOwn ? [] : all.nodes.filter((n) => n.owner === 'mycroft').map((n) => n.id),
  );
  const tree: ThreadTree = {
    nodes: all.nodes.filter((n) => !hidden.has(n.id)),
    links: all.links.filter((l) => !hidden.has(l.from) && !hidden.has(l.to)),
  };
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const nesting = tree.links.filter((l) => NESTS.has(l.kind) && byId.has(l.from) && byId.has(l.to));
  const parentLink = new Map(nesting.map((l) => [l.to, l]));
  const at = (n: TreeNode) => new Date(n.startedAt).getTime();
  const order = { thread: 0, session: 1, agent: 2 } as const;

  const build = (node: TreeNode, via: TreeLink | null, seen: Set<string>): Branch => {
    const inside = new Set(seen).add(node.id);
    const children = nesting
      .filter((l) => l.from === node.id && !inside.has(l.to))
      .map((l) => build(byId.get(l.to) as TreeNode, l, inside))
      .sort((a, b) => order[a.node.kind] - order[b.node.kind] || at(a.node) - at(b.node));
    const messaged = tree.links
      .filter((l) => (l.kind === 'messaged' || l.kind === 'acted_on') && l.from === node.id)
      .map((l) => ({ label: byId.get(l.to)?.label ?? l.to, count: l.count }));
    return { node, via, children, messaged };
  };
  return tree.nodes
    .filter((n) => !parentLink.has(n.id))
    .sort((a, b) => at(b) - at(a))
    .map((n) => build(n, null, new Set()));
}
