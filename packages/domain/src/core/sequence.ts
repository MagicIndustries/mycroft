// Which pieces of one thread's work may run at the same time. Every piece of
// a thread works in the thread's one folder, and in the thread's one worktree
// of each repo it has. Two workers changing the same git worktree at once
// would commit each other's half-made changes, so pieces that work in a repo
// go one after the other, in the order they were added. A piece that only
// reads and writes plain files in the folder (`scratch`) runs alongside
// anything. Pure: the facts are handed in.

export interface Sequenced {
  id: number;
  title: string;
  state: string;
  /** Whether it touches none of the thread's repos. */
  scratch: boolean;
  /** Whether a start of it is in hand right now. */
  starting: boolean;
}

/**
 * The piece this one waits for before it may start, or null when it may start
 * now. `repos` names the repos the thread has; with none, nothing waits.
 */
export function waitsFor(
  item: Sequenced,
  all: readonly Sequenced[],
  repos: readonly string[],
): Sequenced | null {
  if (repos.length === 0 || item.scratch) return null;
  return (
    all.find(
      (other) =>
        other.id !== item.id &&
        !other.scratch &&
        (other.state === 'working' ||
          // One added earlier that is still to start, or is starting, goes first.
          (other.id < item.id && (other.state === 'waiting' || other.starting))),
    ) ?? null
  );
}

/** Why a piece waits on another, as the record and the status answer say it. */
export function waitText(other: { title: string }, repos: readonly string[]): string {
  const repo =
    repos.length === 1 ? `the repo ${repos[0]}` : `this thread's repos (${repos.join(', ')})`;
  return `It waits for "${other.title}" to finish first: both work in ${repo}, so they go one after the other.`;
}
