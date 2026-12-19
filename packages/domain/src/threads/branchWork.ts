import { branchUrl, commitUrl, webUrlOf } from '@app/shared/gitLinks.js';
import { git } from './workspace.js';

// What a thread's sessions have committed, said in the thread's history. A
// research thread once committed its write-up to a branch and the only sign
// was a sentence in the session's own reply (2026-12-19). This is read from
// git each time the history is shown, so it is never out of date and nothing
// is stored: the line sits at the time of the latest commit.

export interface BranchWork {
  repo: string;
  branch: string;
  /** The repo's page on the web, when its remote is one that has pages. */
  web: string | null;
  /** How many commits the branch has that its starting point does not. */
  ahead: number;
  /** The latest of them, newest first: short hash and subject. */
  commits: { sha: string; subject: string }[];
  /** When the newest was made. */
  latestAt: Date;
  /** Whether the remote has the branch, and all of it. */
  pushed: 'yes' | 'partly' | 'no';
  /** Whether the work has been found on the repo's default branch. */
  landed: boolean;
  /** Files changed and not committed. */
  uncommitted: number;
}

// The most commits named in the line; the rest are counted.
const NAMED = 5;

/** What git says a thread's branch holds beyond where it started; null when it holds nothing or cannot be read. */
export async function readBranchWork(worktree: {
  name: string;
  tree: string;
  branch: string;
  baseSha: string;
  landedAt: Date | null;
}): Promise<BranchWork | null> {
  const range = `${worktree.baseSha}..HEAD`;
  const count = Number(await git(worktree.tree, 'rev-list', '--count', range));
  if (!Number.isInteger(count) || count === 0) return null;
  const log = await git(worktree.tree, 'log', range, `-n${NAMED}`, '--format=%h%x09%cI%x09%s');
  const rows = (log ?? '')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));
  const first = rows[0];
  if (!first) return null;
  const remote = `refs/remotes/origin/${worktree.branch}`;
  const onRemote = await git(worktree.tree, 'rev-parse', '--verify', '--quiet', remote);
  const unpushed = onRemote
    ? Number(await git(worktree.tree, 'rev-list', '--count', `${remote}..HEAD`))
    : count;
  const status = await git(worktree.tree, 'status', '--porcelain');
  return {
    repo: worktree.name,
    branch: worktree.branch,
    web: webUrlOf(await git(worktree.tree, 'remote', 'get-url', 'origin')),
    ahead: count,
    commits: rows.map(([sha, , ...subject]) => ({ sha: sha ?? '', subject: subject.join('\t') })),
    latestAt: new Date(first[1] ?? Date.now()),
    pushed: !onRemote ? 'no' : unpushed === 0 ? 'yes' : 'partly',
    landed: worktree.landedAt !== null,
    uncommitted: status ? status.split('\n').filter(Boolean).length : 0,
  };
}

/** The line, as markdown. A commit or the branch is linked only when the remote has it. */
export function branchLine(work: BranchWork): string {
  const linked = work.web !== null && work.pushed !== 'no';
  const branch =
    linked && work.web
      ? `[\`${work.branch}\`](${branchUrl(work.web, work.branch)})`
      : `\`${work.branch}\``;
  const where = work.landed
    ? 'and is on the default branch'
    : work.pushed === 'yes'
      ? 'pushed, not merged'
      : work.pushed === 'partly'
        ? 'only partly pushed'
        : 'not pushed: it is only on this machine';
  const commits = work.commits.map(({ sha, subject }) => {
    const hash =
      work.web && work.pushed === 'yes'
        ? `[\`${sha}\`](${commitUrl(work.web, sha)})`
        : `\`${sha}\``;
    return `- ${hash} ${subject}`;
  });
  const more = work.ahead - work.commits.length;
  return [
    `This thread has committed to the branch ${branch} of ${work.repo}: ${work.ahead} ${work.ahead === 1 ? 'commit' : 'commits'}, ${where}.`,
    '',
    ...commits,
    ...(more > 0 ? [`- and ${more} earlier`] : []),
    ...(work.uncommitted > 0
      ? [
          '',
          `${work.uncommitted} ${work.uncommitted === 1 ? 'file is' : 'files are'} changed and not committed.`,
        ]
      : []),
  ].join('\n');
}
