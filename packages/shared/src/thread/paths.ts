// File paths in what is said: finding them in text, and saying what kind of
// thing a file is from its name. Shared by the console (which makes them
// links and previews) and the server (which lists what a thread produced).
// Pure.

export const FILE_KIND = ['image', 'video', 'page', 'document', 'other'] as const;
export type FileKind = (typeof FILE_KIND)[number];

const KINDS: Record<string, FileKind> = {
  svg: 'image',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  avif: 'image',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  html: 'page',
  htm: 'page',
  md: 'document',
  txt: 'document',
  pdf: 'document',
  json: 'document',
  csv: 'document',
};

const extension = (path: string) => /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? '';

/** What kind of thing a file is, by its name. */
export const fileKind = (path: string): FileKind => KINDS[extension(path)] ?? 'other';

/** Whether a file is words that can be read in place: markdown, plain text, JSON, CSV. */
export const isReadable = (path: string): boolean =>
  ['md', 'txt', 'json', 'csv'].includes(extension(path));

/** The type a browser is told an image is; null for a file that is not shown as a picture. */
export function imageType(path: string): string | null {
  const ext = extension(path);
  if (fileKind(path) !== 'image') return null;
  return ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
}

// An absolute path: from the root of the disk, under one of the places files
// live on a Mac or Linux machine, or from the home folder (~/). Requiring the
// first folder keeps "and/or" and the path part of a web address out.
const ROOTS = 'Users|home|private|tmp|var|opt|Volumes|Applications|etc|usr';
const SEGMENT = '[\\w@.+\\-]+';
const ABSOLUTE = `(?:~|/(?:${ROOTS}))(?:/${SEGMENT})+/?`;
// A relative path is only taken for one when it has a folder and ends in a
// kind of file Mycroft knows: "design/icon/opus/cloche.svg".
const KNOWN = Object.keys(KINDS).join('|');
const RELATIVE = `${SEGMENT}(?:/${SEGMENT})+\\.(?:${KNOWN})`;
const ANY = new RegExp(`(?<![\\w/@.:\\-])(${ABSOLUTE}|${RELATIVE})(?![\\w/])`, 'g');
const WHOLE = new RegExp(`^(?:${ABSOLUTE}|${RELATIVE})$`);

/** Whether the whole of this text is one path. */
export const isPath = (text: string): boolean => WHOLE.test(text.trim());

/** Whether a path starts from the disk's root or the home folder. */
export const isAbsolute = (path: string): boolean => path.startsWith('/') || path.startsWith('~');

export interface PathPart {
  text: string;
  /** Set when this part is a path. */
  path?: string;
}

/** Text cut into the paths in it and what lies between them, in order. */
export function splitPaths(text: string): PathPart[] {
  const parts: PathPart[] = [];
  let from = 0;
  for (const match of text.matchAll(ANY)) {
    const at = match.index ?? 0;
    // A sentence's full stop is not part of the path.
    const found = (match[1] ?? '').replace(/[.,;:]+$/, '');
    if (found === '') continue;
    if (at > from) parts.push({ text: text.slice(from, at) });
    parts.push({ text: found, path: found });
    from = at + found.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** Every path in the text, each once, in the order they appear. */
export function pathsIn(text: string): string[] {
  const seen = new Set<string>();
  for (const part of splitPaths(text)) if (part.path) seen.add(part.path);
  return [...seen];
}

// A page published to claude.ai: the address a session hands back after it
// publishes an artifact. Both forms Claude uses are taken.
const PAGE = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[\w-]+/g;

/** Every published page's address in the text, each once, in the order they appear. */
export function pagesIn(text: string): string[] {
  return [...new Set(text.match(PAGE) ?? [])];
}
