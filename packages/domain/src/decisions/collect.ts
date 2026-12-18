import type { DecisionKind } from '@app/shared/decision/decision.constants.js';

// Reading decisions and rules out of files that already hold them, so they can
// be put in the register. Pure: files are read elsewhere and handed in.
//
// Two kinds of file are read by rule, with no model: a notes ("memory") file,
// which holds one fact and says what kind it is in its front matter, and a
// decision record (ADR), which is one decision per file. A file of
// instructions written as prose (CLAUDE.md, AGENTS.md) holds many rules in no
// fixed shape and is read by a model instead; see extractRules.ts.

export interface Found {
  title: string;
  kind: DecisionKind;
  decision: string;
  context: string | null;
  /** The file it came from, as the operator would recognise it. */
  source: string;
}

/** Where Claude Code keeps the notes of sessions started in a folder: its path with `/` and `.` turned to `-`. */
export const notesFolderName = (folder: string): string => folder.replace(/[/.]/g, '-');

/** A file's front matter as flat `key: value` pairs, whatever it is nested under, and the text after it. */
export function frontMatter(text: string): { fields: Record<string, string>; body: string } {
  const hit = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!hit) return { fields: {}, body: text };
  const fields: Record<string, string> = {};
  for (const line of (hit[1] ?? '').split(/\r?\n/)) {
    const pair = /^\s*([A-Za-z_][\w-]*):\s*(.+)$/.exec(line);
    if (pair?.[1] && pair[2]) fields[pair[1]] = pair[2].trim().replace(/^["'](.*)["']$/, '$1');
  }
  return { fields, body: text.slice(hit[0].length) };
}

// What each type of note is in the register. A note of guidance on how to work
// is a standing instruction; one about the person is a preference; one about
// the work is a requirement of the product. A pointer to somewhere else is not
// a decision and is left out.
const NOTE_KIND: Record<string, DecisionKind> = {
  feedback: 'instruction',
  user: 'preference',
  project: 'product',
};

/** One notes file as a record, or null when it is not one (an index, a pointer, no type). */
export function readNote(text: string, source: string): Found | null {
  const { fields, body } = frontMatter(text);
  const kind = NOTE_KIND[fields['type'] ?? ''];
  const said = body.trim();
  if (!kind || said === '') return null;
  const title = (fields['description'] || fields['name'] || '').trim();
  if (title === '') return null;
  return {
    title: title.slice(0, 200),
    kind,
    decision: said,
    context: `A note kept for sessions started in this folder (type "${fields['type']}").`,
    source,
  };
}

/** The text under a heading, up to the next heading of the same or a higher level. */
function section(text: string, name: RegExp): string | null {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex(
    (line) => /^#{1,6}\s/.test(line) && name.test(line.replace(/^#+\s*/, '')),
  );
  if (at === -1) return null;
  const level = /^#+/.exec(lines[at] ?? '')?.[0].length ?? 1;
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((line) => new RegExp(`^#{1,${level}}\\s`).test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim() || null;
}

/**
 * One decision record as a record: its first heading is the title, its
 * "Decision" section what was decided, its "Context" what forced it. Null when
 * it has no heading. A record with no "Decision" section is kept whole.
 */
export function readAdr(text: string, source: string): Found | null {
  const { body } = frontMatter(text);
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  if (!heading) return null;
  const status = section(body, /^status\b/i);
  const decision = section(body, /^decision\b/i);
  const context = section(body, /^context\b/i);
  return {
    title: heading.slice(0, 200),
    kind: 'architecture',
    decision: decision ?? body.replace(/^#\s+.+$/m, '').trim(),
    context:
      [status ? `Status in the file: ${status.split('\n')[0]}` : null, context]
        .filter(Boolean)
        .join('\n') || null,
    source,
  };
}

/** What is not in the register yet: nothing already there has the same source and title. */
export function fresh(
  found: Found[],
  existing: { source: string | null; title: string }[],
): Found[] {
  const have = new Set(existing.map((row) => `${row.source ?? ''}\n${row.title}`));
  const out: Found[] = [];
  for (const item of found) {
    const key = `${item.source}\n${item.title}`;
    if (have.has(key)) continue;
    have.add(key);
    out.push(item);
  }
  return out;
}

// ---- rules read out of prose files: not twice ----

// Compared without regard to spacing, emphasis marks or case.
export const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[`*_>#|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A short mark of a file's contents: the same file gives the same mark. */
export function versionOf(text: string): string {
  // FNV-1a, 32 bit: enough to tell whether a file changed since it was read.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const QUOTE = /The file says: "([\s\S]*?)"(?:\nFile version: ([0-9a-f]{8}))?$/;

/** What a collected rule's context says of where it came from. */
export function quoted(context: string | null): { quote: string; version: string | null } | null {
  const hit = QUOTE.exec(context ?? '');
  return hit?.[1] ? { quote: hit[1], version: hit[2] ?? null } : null;
}

/** The context kept on a rule read out of a file: the words it rests on, and which version of the file. */
export const quotedContext = (quote: string, version: string): string =>
  `The file says: "${quote}"\nFile version: ${version}`;

/**
 * Rules read from a file that are not already said: the quote a rule rests on
 * is not in a file read before it (a copy of the same instructions under
 * another name), and does not overlap the quote of a rule already collected.
 */
export function notSaidBefore(
  found: Found[],
  /** The text of files already read for the same project in this pass. */
  earlierFiles: string[],
  /** The quotes of rules already in the register for the project. */
  collected: string[],
): Found[] {
  const before = earlierFiles.map(plain);
  const have = collected.map(plain);
  return found.filter((item) => {
    const quote = plain(quoted(item.context)?.quote ?? '');
    if (quote === '') return true;
    if (before.some((text) => text.includes(quote))) return false;
    if (have.some((other) => other.includes(quote) || quote.includes(other))) return false;
    have.push(quote);
    return true;
  });
}
