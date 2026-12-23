// Where a commit, a branch or a pull request can be opened on the web, worked
// out from a repo's remote. Wherever the console shows one of these, it is a
// link to that page. Plain functions over strings, shared by the server that
// knows the remotes and the screens that draw the links.

/**
 * The web address of a repo from its remote: `git@github.com:owner/name.git`,
 * `ssh://git@github.com/owner/name.git` and `https://github.com/owner/name`
 * all give `https://github.com/owner/name`. Null for a remote that is a path
 * on disk or cannot be read.
 */
export function webUrlOf(remote: string | null | undefined): string | null {
  if (!remote) return null;
  const text = remote
    .trim()
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  const scp = /^[\w.-]+@([\w.-]+):([\w.-]+(?:\/[\w.-]+)+)$/.exec(text);
  if (scp) return `https://${scp[1]}/${scp[2]}`;
  const url =
    /^(?:https?|ssh|git):\/\/(?:[^@/]+@)?([\w.-]+)(?::\d+)?\/([\w.-]+(?:\/[\w.-]+)+)$/.exec(text);
  return url ? `https://${url[1]}/${url[2]}` : null;
}

// These paths are GitHub's. Another host's pages may be laid out differently;
// every remote Mycroft knows today is on GitHub.
export const commitUrl = (web: string, sha: string) => `${web}/commit/${sha}`;
export const branchUrl = (web: string, branch: string) =>
  `${web}/tree/${branch.split('/').map(encodeURIComponent).join('/')}`;
export const pullUrl = (web: string, number: number | string) => `${web}/pull/${number}`;

export interface TextPart {
  text: string;
  /** Where it opens; absent for plain text. */
  href?: string;
  /** What kind of thing the link is: a pull request is shown apart from the rest. */
  kind?: 'pull' | 'commit' | 'branch' | 'link';
}

const PULL = /^https?:\/\/[\w.-]+\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/;

// A web address; a commit named as one ("commit 1a2b3c4"); a pull request
// named by number ("PR #12"); a branch named as one ("branch feat/x", a name
// with a slash or a dash in it, so an ordinary word after "branch" is left
// alone); and a branch of the shape Mycroft gives its threads
// ("mycroft/t313-trial-of-…"), wherever it is. All but the first can only be
// linked when the repo the text is about is known.
const FIND =
  /(https?:\/\/[^\s<>"'`)\]]+[^\s<>"'`)\].,;:!?])|\b(commit|merged|merge|sha)(\s+)([0-9a-f]{7,40})\b|\b(PR|pull request)(\s+)#(\d+)\b|\b(branch)(\s+`?)(\w+(?:[./-]\w+)*[/-]\w+(?:[./-]\w+)*)|\b(mycroft\/t\d+(?:-[\w]+)*)/gi;

/**
 * A line of text cut into plain parts and links. `web` is the web address of
 * the repo the text is about, when there is exactly one; without it only whole
 * addresses in the text are linked.
 */
export function linkText(text: string, web: string | null = null): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  const plain = (to: number) => {
    if (to > at) parts.push({ text: text.slice(at, to) });
  };
  for (const found of text.matchAll(FIND)) {
    const start = found.index;
    const [whole, address, word, gap, sha, pr, prGap, number, branchWord, , named, own] = found;
    if (address) {
      plain(start);
      const pull = PULL.exec(address);
      parts.push(
        pull
          ? { text: `${pull[2]}#${pull[3]}`, href: address, kind: 'pull' }
          : { text: address, href: address, kind: 'link' },
      );
    } else if (sha && word && web) {
      plain(start + word.length + (gap?.length ?? 0));
      parts.push({ text: sha, href: commitUrl(web, sha), kind: 'commit' });
    } else if (number && pr && web) {
      plain(start + pr.length + (prGap?.length ?? 0));
      parts.push({ text: `#${number}`, href: pullUrl(web, number), kind: 'pull' });
    } else if (named && branchWord && web) {
      const skip = whole.length - named.length;
      plain(start + skip);
      parts.push({ text: named, href: branchUrl(web, named), kind: 'branch' });
      at = start + skip + named.length;
      continue;
    } else if (own && web) {
      plain(start);
      parts.push({ text: own, href: branchUrl(web, own), kind: 'branch' });
    } else continue;
    at = start + whole.length;
  }
  plain(text.length);
  return parts;
}

export interface PullRequest {
  href: string;
  /** `name#12`. */
  label: string;
}

/** Every pull request these texts name, each once, in the order first named. */
export function pullRequestsIn(texts: string[], web: string | null = null): PullRequest[] {
  const seen = new Map<string, PullRequest>();
  for (const text of texts)
    for (const part of linkText(text, web))
      if (part.kind === 'pull' && part.href) {
        const pull = PULL.exec(part.href);
        const href = pull ? pull[0] : part.href;
        const label = pull
          ? `${pull[2]}#${pull[3]}`
          : `${web?.split('/').at(-1) ?? ''}${part.text}`;
        if (!seen.has(href)) seen.set(href, { href, label });
      }
  return [...seen.values()];
}
