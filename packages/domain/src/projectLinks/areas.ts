import type { ProjectAreaWhat } from '@app/shared/projectArea/projectArea.constants.js';

// Project areas: the places in a repo that belong to a body of work (the
// screens, folders, tables and routes of the Brickieverse, say). Pure.
//
// The operator, 2026-12-26: a project's light definition is its name,
// description, repos and words; the deeper one is an analysis that stores more,
// so where a thread belongs can be looked up. A thread then joins a project
// when the files its branch changes fall in that project's areas, not because
// its words mention the project in passing.

export interface AreaFacts {
  project_id: number;
  repo_id: number;
  path: string;
  status: string;
}

const norm = (p: string) =>
  p
    .trim()
    .replace(/^\.?\//, '')
    .replace(/\/+$/, '');

/** A glob (`*` within a segment, `**` across them) as a regular expression. */
function globRe(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i] ?? '';
    if (ch === '*' && glob[i + 1] === '*') {
      re += '.*';
      i += glob[i + 2] === '/' ? 2 : 1;
    } else if (ch === '*') re += '[^/]*';
    else if (ch === '?') re += '[^/]';
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}(/.*)?$`);
}

/** Whether a file is in an area: the file itself, under the folder, or matched by the glob. */
export function inArea(area: string, file: string): boolean {
  const a = norm(area);
  const f = norm(file);
  if (a === '' || f === '') return false;
  if (/[*?]/.test(a)) return globRe(a).test(f);
  return f === a || f.startsWith(`${a}/`);
}

/** The projects whose active areas hold any of the files changed, each once. */
export function projectsForFiles(
  areas: readonly AreaFacts[],
  changed: readonly { repo_id: number; files: readonly string[] }[],
): number[] {
  const found: number[] = [];
  for (const area of areas) {
    if (area.status !== 'active' || found.includes(area.project_id)) continue;
    const files = changed.filter((c) => c.repo_id === area.repo_id).flatMap((c) => c.files);
    if (files.some((f) => inArea(area.path, f))) found.push(area.project_id);
  }
  return found;
}

// ---- proposing areas ----

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'update', 'design']);

/** The words of a name, file or folder: split on case, separators and digits, lower case, singular. */
export function wordsOf(text: string): string[] {
  return text
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .map((w) =>
      w
        .toLowerCase()
        .replace(/(ies)$/, 'ie')
        .replace(/s$/, ''),
    )
    .filter((w) => w.length > 0);
}

/** Each name, alias or term as the sequence of words a path must hold. */
export function phrasesOf(names: readonly string[]): string[][] {
  const out: string[][] = [];
  for (const name of names) {
    const words = wordsOf(name).filter((w) => !STOP.has(w));
    if (words.length === 0) continue;
    if (!out.some((p) => p.join(' ') === words.join(' '))) out.push(words);
  }
  return out;
}

const holds = (segment: string[], phrase: string[]) =>
  segment.some((_, i) => phrase.every((w, j) => segment[i + j] === w));

/** What a place in a repo is, from where it sits. */
export function whatOf(path: string, folder: boolean): ProjectAreaWhat {
  const p = path.toLowerCase();
  if (/(^|\/)(migrations?|schema|tables?)(\/|$)|\.sql$|\.table\.ts$/.test(p)) return 'table';
  if (/(^|\/)(screens?|pages?|views?)(\/|$)|screen\.[jt]sx?$/.test(p)) return 'screen';
  if (/(^|\/)(routes?|routers?|api)(\/|$)|\.(router|routes?)\.[jt]s$/.test(p)) return 'route';
  return folder ? 'folder' : 'file';
}

export interface Candidate {
  path: string;
  what: ProjectAreaWhat;
  /** How many files of the repo sit in it. */
  files: number;
}

/**
 * The places in a repo whose names hold one of the project's phrases: the
 * shallowest folder whose name does, else the file. A file inside a folder
 * already found is not listed again.
 */
export function candidatesFor(files: readonly string[], names: readonly string[]): Candidate[] {
  const phrases = phrasesOf(names);
  if (phrases.length === 0) return [];
  const found = new Map<string, Candidate>();
  for (const file of files) {
    const parts = norm(file).split('/');
    let at: { path: string; folder: boolean } | null = null;
    for (let i = 0; i < parts.length; i++) {
      const segment = wordsOf(parts[i] ?? '');
      if (phrases.some((p) => holds(segment, p))) {
        at = { path: parts.slice(0, i + 1).join('/'), folder: i < parts.length - 1 };
        break;
      }
    }
    if (!at) continue;
    const have = found.get(at.path);
    if (have) have.files += 1;
    else found.set(at.path, { path: at.path, what: whatOf(at.path, at.folder), files: 1 });
  }
  const list = [...found.values()];
  return list.filter((c) => !list.some((o) => o !== c && c.path.startsWith(`${o.path}/`)));
}

/** A repo's folders down to a depth, for the model to see what is there. */
export function foldersOf(files: readonly string[], depth: number): string[] {
  const dirs = new Set<string>();
  for (const file of files) {
    const parts = norm(file).split('/');
    for (let i = 1; i < parts.length && i <= depth; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  return [...dirs].sort();
}

/** Whether a path the model gave is really in the repo: a file, or a folder holding some. */
export function existsIn(files: readonly string[], path: string): boolean {
  const p = norm(path);
  if (p === '') return false;
  return files.some((f) => inArea(p, f));
}
