// Reading what a repo's remote holds, and telling what changed since last
// time. Pure: the text comes from `git ls-remote --symref origin HEAD
// 'refs/tags/*'`, which reads the remote and changes nothing in the checkout.

export interface RemoteState {
  /** The remote's default branch and its newest commit, when the remote says. */
  head: { branch: string; sha: string } | null;
  /** Tag name to the commit it points at. */
  tags: Map<string, string>;
}

export function parseLsRemote(text: string): RemoteState {
  let branch: string | null = null;
  let headSha: string | null = null;
  const tags = new Map<string, string>();
  for (const line of text.split('\n')) {
    const [left, right] = line.split('\t');
    if (!left || !right) continue;
    if (left.startsWith('ref: ') && right === 'HEAD') {
      branch = left.slice('ref: refs/heads/'.length);
    } else if (right === 'HEAD') {
      headSha = left;
    } else if (right.startsWith('refs/tags/')) {
      // An annotated tag is listed twice; the `^{}` line names the commit.
      const peeled = right.endsWith('^{}');
      const name = right.slice('refs/tags/'.length, peeled ? -3 : undefined);
      if (peeled || !tags.has(name)) tags.set(name, left);
    }
  }
  return { head: branch && headSha ? { branch, sha: headSha } : null, tags };
}

export interface Change {
  kind: 'commits' | 'tag';
  ref: string;
  sha: string;
  /** What it was before, for a branch that moved. */
  from: string | null;
}

/** The refs to remember for a state: the default branch as `branch:<name>`, tags as `tag:<name>`. */
export function refsOf(state: RemoteState): Map<string, string> {
  const refs = new Map<string, string>();
  if (state.head) refs.set(`branch:${state.head.branch}`, state.head.sha);
  for (const [name, sha] of state.tags) refs.set(`tag:${name}`, sha);
  return refs;
}

/**
 * What is new since the refs last seen. A repo seen for the first time has no
 * news: everything in it is remembered and nothing is reported.
 */
export function changesSince(seen: ReadonlyMap<string, string>, now: RemoteState): Change[] {
  if (seen.size === 0) return [];
  const changes: Change[] = [];
  for (const [ref, sha] of refsOf(now)) {
    const before = seen.get(ref);
    if (before === sha) continue;
    if (ref.startsWith('branch:'))
      changes.push({ kind: 'commits', ref: ref.slice(7), sha, from: before ?? null });
    else if (before === undefined)
      changes.push({ kind: 'tag', ref: ref.slice(4), sha, from: null });
  }
  return changes;
}
