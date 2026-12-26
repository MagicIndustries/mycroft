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
/** A word or phrase the operator uses for a project, from the terms on record. */
export interface KnownTerm {
  project_id: number;
  term: string;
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

const words = (name: string, aliases: string | null, terms: readonly string[] = []) =>
  [name, ...(aliases ?? '').split(','), ...terms].map((w) => w.trim()).filter((w) => w.length > 1);

/** Whether the text uses a word as a word: not inside a longer name or path segment. */
export function names(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^A-Za-z0-9_-])${escaped}($|[^A-Za-z0-9_-])`, 'i').test(text);
}

/** Whether the text starts with the word (after an optional "the", "for" or "on"). */
export function leadsWith(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(
    `^\\s*(?:(?:for|on|in)\\s+)?(?:the\\s+)?${escaped}($|[^A-Za-z0-9_-])`,
    'i',
  ).test(text);
}

export function linksFor(
  text: string,
  repos: readonly KnownRepo[],
  projects: readonly KnownProject[],
  members: readonly Membership[],
  /** Terms in force. One for a repo's own project names the repo. */
  terms: readonly KnownTerm[] = [],
): Found {
  const termsOf = (project_id: number) =>
    terms.filter((t) => t.project_id === project_id).map((t) => t.term);
  const named = repos.filter((r) =>
    words(r.name, r.aliases, termsOf(r.project_id)).some((w) => names(text, w)),
  );
  const links: FoundLink[] = [];
  const add = (project_id: number, how: FoundLink['how']) => {
    if (!links.some((l) => l.project_id === project_id)) links.push({ project_id, how });
  };
  for (const repo of named) add(repo.project_id, 'prompt');
  // A standing or one-off project the text names. A repo's own project is
  // reached through the repo, so that one alias list serves both.
  const wider = projects.filter((p) => p.kind !== 'repo');
  const wordsOf = (p: KnownProject) => words(p.name, p.aliases, termsOf(p.id));
  for (const project of wider.filter((p) => p.kind === 'area'))
    if (wordsOf(project).some((w) => names(text, w))) add(project.id, 'prompt');
  // An initiative's name in passing is not what the work is about: notes on
  // RN screens that mention "the Brickieverse card" and "the path widget" were
  // filed under both (the operator, 2026-12-26). One counts only when the text
  // leads with it ("The Path: ..."), or when it is the one initiative named
  // and no repo is. Otherwise it waits for the files the work changes to say so.
  const initiatives = wider.filter(
    (p) => p.kind === 'initiative' && wordsOf(p).some((w) => names(text, w)),
  );
  for (const project of initiatives)
    if (
      wordsOf(project).some((w) => leadsWith(text, w)) ||
      (initiatives.length === 1 && named.length === 0)
    )
      add(project.id, 'prompt');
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

// ---- terms Mycroft proposes ----

/**
 * Which proposed terms may be put forward, by rule. A term must be words the
 * operator actually typed in the thread; it must not already name anything
 * (a project, a repo, an alias, a term in force or already proposed); and it
 * must not be something they also typed in a thread filed elsewhere, since a
 * word used for two projects tells them apart no better than no word.
 */
export function usableTerms(
  offered: string[],
  /** What the operator typed in the thread that was filed by hand. */
  typed: string,
  /** Every name, alias and term already on record, for any project. */
  taken: string[],
  /** What the operator typed in threads filed under other projects. */
  elsewhere: string[],
): string[] {
  const have = new Set(taken.map((t) => t.trim().toLowerCase()));
  const out: string[] = [];
  for (const raw of offered) {
    const term = raw.trim().replace(/\s+/g, ' ');
    const key = term.toLowerCase();
    if (term.length < 3 || have.has(key)) continue;
    if (!names(typed, term)) continue;
    if (elsewhere.some((text) => names(text, term))) continue;
    have.add(key);
    out.push(term);
  }
  return out;
}
