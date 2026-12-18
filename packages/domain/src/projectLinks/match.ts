// Which repos and projects a piece of text is about, worked out from records
// alone. Pure: no model is asked. It is the first thing tried for a new thread,
// and what it finds is corrected later by what the thread's sessions do.

export interface KnownRepo {
  id: number;
  name: string;
  aliases: string | null;
  /** The repo's own project. */
  project_id: number;
}
export interface KnownProject {
  id: number;
  name: string;
  kind: 'repo' | 'area' | 'initiative';
  aliases: string | null;
}
export interface Membership {
  project_id: number;
  repo_id: number;
}
export interface FoundLink {
  project_id: number;
  /** prompt: the text names it. area: every repo the text names is in it. */
  how: 'prompt' | 'area';
}
export interface Found {
  /** The repos the text names. */
  repos: number[];
  links: FoundLink[];
  /** The one project the thread is filed under, when the rules settle on one. */
  primary: number | null;
}

const words = (name: string, aliases: string | null) =>
  [name, ...(aliases ?? '').split(',')].map((w) => w.trim()).filter((w) => w.length > 1);

/** Whether the text uses a word as a word: not inside a longer name or path segment. */
export function names(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^A-Za-z0-9_-])${escaped}($|[^A-Za-z0-9_-])`, 'i').test(text);
}

export function linksFor(
  text: string,
  repos: readonly KnownRepo[],
  projects: readonly KnownProject[],
  members: readonly Membership[],
): Found {
  const named = repos.filter((r) => words(r.name, r.aliases).some((w) => names(text, w)));
  const links: FoundLink[] = [];
  const add = (project_id: number, how: FoundLink['how']) => {
    if (!links.some((l) => l.project_id === project_id)) links.push({ project_id, how });
  };
  for (const repo of named) add(repo.project_id, 'prompt');
  // A standing or one-off project the text names. A repo's own project is
  // reached through the repo, so that one alias list serves both.
  const wider = projects.filter((p) => p.kind !== 'repo');
  for (const project of wider)
    if (words(project.name, project.aliases).some((w) => names(text, w))) add(project.id, 'prompt');
  // The area that holds every repo named, when exactly one does. An initiative
  // is never guessed this way: it is named, or inherited from a parent thread.
  if (named.length > 0) {
    const holding = wider.filter(
      (p) =>
        p.kind === 'area' &&
        named.every((r) => members.some((m) => m.project_id === p.id && m.repo_id === r.id)),
    );
    if (holding.length === 1 && holding[0]) add(holding[0].id, 'area');
  }
  const kindOf = new Map(projects.map((p) => [p.id, p.kind]));
  const ofKind = (kind: KnownProject['kind']) =>
    links.filter((l) => kindOf.get(l.project_id) === kind);
  const one = (found: FoundLink[]) => (found.length === 1 && found[0] ? found[0].project_id : null);
  const primary = one(ofKind('initiative')) ?? one(ofKind('area')) ?? one(ofKind('repo'));
  return { repos: named.map((r) => r.id), links, primary };
}
