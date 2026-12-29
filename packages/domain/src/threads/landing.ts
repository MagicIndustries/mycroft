// Working out, from what git says, whether a thread's branch has landed on its
// repo's default branch and what it would conflict with. Pure: the git output
// is read elsewhere and handed in, so the rules can be tested without a repo.

export interface LandingFacts {
  /** The commit the branch started from. */
  base: string;
  /** The branch's tip now. */
  head: string;
  /** Commits on the branch that are not on the default branch. */
  ahead: number;
  /** Commits on the default branch that are not on the branch. */
  behind: number;
  /** The tree a merge of the branch into the default branch would make; null when unknown. */
  mergedTree: string | null;
  /** The default branch's own tree. */
  mainTree: string | null;
}

/**
 * Whether the branch's work is on the default branch. A branch nothing was
 * committed to has not landed. One whose commits are all on the default branch
 * has (a merge or a fast-forward). One whose commits are not, but whose merge
 * would change nothing, has too: its work went in as other commits (a squash).
 *
 * The exception is a branch that already holds everything on the default
 * branch and still adds nothing to it: it took the default branch in and gave
 * up its own changes on the way (a conflict settled the other side's way, or a
 * change put back). Nothing of its own is on the default branch, so it has not
 * landed. A squash always leaves the default branch with a commit the branch
 * lacks, unless the branch has merged since, by which time the landing was
 * already seen.
 */
export function hasLanded(facts: LandingFacts): boolean {
  if (facts.head === facts.base) return false;
  if (facts.ahead === 0) return true;
  if (facts.behind === 0) return false;
  return facts.mergedTree !== null && facts.mergedTree === facts.mainTree;
}

/**
 * Whether a branch that landed has been worked on since. A thread at the top
 * stays open after its branch lands and its session often carries on with the
 * same branch; that later work has not landed, and must be looked at like any
 * other (thread 204, 2026-12-29: 15 commits waited on a branch Mycroft had
 * stopped looking at, with its session saying "waiting for Mycroft to merge").
 */
export function workedOnSinceLanding(facts: {
  /** The branch's tip when it landed. */
  landedHead: string | null;
  /** The branch's tip now. */
  head: string;
  /** Commits on the branch now that the default branch lacked when it landed. */
  newCommits: number;
  /** Files the branch changes against the default branch as it is now. */
  changedFiles: number;
}): boolean {
  if (facts.landedHead !== null && facts.head === facts.landedHead) return false;
  // Taking the default branch in adds commits and changes nothing: not new work.
  return facts.newCommits > 0 && facts.changedFiles > 0;
}

/**
 * What `git merge-tree --write-tree --name-only --no-messages` printed: the
 * tree of the merge on the first line, then the files in conflict.
 */
export function parseMergeTree(out: string): { tree: string | null; files: string[] } {
  const lines = out.split('\n').map((line) => line.trim());
  const tree = lines[0] && /^[0-9a-f]{40,64}$/.test(lines[0]) ? lines[0] : null;
  const files: string[] = [];
  for (const line of lines.slice(1)) {
    if (line === '') break;
    if (!files.includes(line)) files.push(line);
  }
  return { tree, files };
}

/** Other threads a branch would conflict with, and in which files. */
export type Clashes = Map<number, string[]>;

export function readClashes(text: string | null): Clashes {
  const clashes: Clashes = new Map();
  for (const line of (text ?? '').split('\n')) {
    const at = line.indexOf(':');
    const id = Number(line.slice(0, at));
    if (at > 0 && Number.isInteger(id))
      clashes.set(
        id,
        line
          .slice(at + 1)
          .split(',')
          .filter(Boolean),
      );
  }
  return clashes;
}

export function clashText(clashes: Clashes): string | null {
  const lines = [...clashes]
    .filter(([, files]) => files.length > 0)
    .sort(([a], [b]) => a - b)
    .map(([id, files]) => `${id}:${[...files].sort().join(',')}`);
  return lines.length === 0 ? null : lines.join('\n');
}

/** What is in `now` that was not in `before`: a new thread, or new files with a known one. */
export function newClashes(before: Clashes, now: Clashes): Clashes {
  const fresh: Clashes = new Map();
  for (const [id, files] of now) {
    const known = before.get(id) ?? [];
    const added = files.filter((file) => !known.includes(file));
    if (added.length > 0) fresh.set(id, added);
  }
  return fresh;
}
