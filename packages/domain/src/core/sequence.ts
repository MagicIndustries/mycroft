// Which pieces of one thread's work may run at the same time. Every piece of
// a thread works in the thread's one folder, and in the thread's one worktree
// of each repo it has. Two workers changing the same git worktree at once
// would commit each other's half-made changes, so pieces that touch the same
// repo go one after the other, in the order they were added. Pieces on
// different repos run together, and a piece that only reads and writes plain
// files in the folder (it touches no repo) runs alongside anything. Pure: the
// facts are handed in.

export interface Sequenced {
  id: number;
  title: string;
  state: string;
  /** The repos of the thread it touches, by name; none for a scratch piece (order.ts, touchedRepos). */
  repos: readonly string[];
  /** Whether a start of it is in hand right now. */
  starting: boolean;
}

/** The repos two pieces both touch. */
export const sharedRepos = (a: Pick<Sequenced, 'repos'>, b: Pick<Sequenced, 'repos'>): string[] =>
  a.repos.filter((repo) => b.repos.includes(repo));

/**
 * The piece this one waits for before it may start, or null when it may start
 * now: one that touches a repo this one touches too, and is under way, or was
 * added earlier and is still to start.
 */
export function waitsFor(item: Sequenced, all: readonly Sequenced[]): Sequenced | null {
  if (item.repos.length === 0) return null;
  return (
    all.find(
      (other) =>
        other.id !== item.id &&
        sharedRepos(item, other).length > 0 &&
        (other.state === 'working' ||
          // One added earlier that is still to start, or is starting, goes first.
          (other.id < item.id && (other.state === 'waiting' || other.starting))),
    ) ?? null
  );
}

/** Why a piece waits on another, as the record and the status answer say it. */
export function waitText(other: { title: string }, shared: readonly string[]): string {
  const repo =
    shared.length === 1 ? `the repo ${shared[0]}` : `the same repos (${shared.join(', ')})`;
  return `It waits for "${other.title}" to finish first: both work in ${repo}, so they go one after the other.`;
}
