// Taking a repo's agent setup into Mycroft as instruction parts.
//
// `draftsFromKit` is pure: given the files found in a repo, it says which
// parts they would become. Reading the disk (`readKit`) and storing the parts
// are separate, so the mapping can be tested and previewed before anything is
// written.

import type {
  InstructionPartKind,
  InstructionPartLayer,
} from '@app/shared/instructionPart/instructionPart.constants.js';

/** One file of a repo's agent setup. `extras` counts a skill's other files, which are not taken. */
/** `shared` marks a skill the repo only links to, from a pack kept outside its own files. */
export type KitFile = { path: string; text: string; extras?: number; shared?: boolean };

export type PartDraft = {
  name: string;
  title: string;
  kind: InstructionPartKind;
  layer: InstructionPartLayer;
  scope: string | null;
  /** True when the part belongs to the project the kit came from. */
  ofProject: boolean;
  summary: string | null;
  body: string;
  source: string;
};

/** Where a kit came from: the repo's name, and the short prefix its own parts are named with. */
export type KitOrigin = { repo: string; prefix: string; from: string };

/** The `name:` and `description:` of a file's front matter, if it has one. */
export function frontMatter(text: string): { name?: string; description?: string } {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  if (!block) return {};
  const field = (key: string) => {
    const line = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block)?.[1]?.trim();
    return line?.replace(/^(['"])(.*)\1$/, '$2');
  };
  const out: { name?: string; description?: string } = {};
  const name = field('name');
  const description = field('description');
  if (name) out.name = name;
  if (description) out.description = description;
  return out;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/\.md$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const ROOT_FILES: Record<string, { kind: InstructionPartKind; title: string; suffix: string }> = {
  'CLAUDE.md': { kind: 'rule', title: 'Rules for agents', suffix: 'rules' },
  '.claude/CLAUDE.md': { kind: 'rule', title: 'Further rules for agents', suffix: 'rules-more' },
  'AGENTS.md': { kind: 'rule', title: 'Agent conventions', suffix: 'agents' },
  'CONTEXT.md': { kind: 'notes', title: 'Domain notes', suffix: 'context' },
};

/** The parts a repo's files would become. Files it does not recognise are left out. */
export function draftsFromKit(files: readonly KitFile[], origin: KitOrigin): PartDraft[] {
  const drafts: PartDraft[] = [];
  const own = { layer: 'project' as const, scope: null, ofProject: true };
  for (const file of files) {
    const source = `${origin.from}: ${origin.repo}/${file.path}`;
    const root = ROOT_FILES[file.path];
    const meta = frontMatter(file.text);
    if (root) {
      drafts.push({
        ...own,
        name: `${origin.prefix}-${root.suffix}`,
        title: `${root.title} (${origin.repo})`,
        kind: root.kind,
        summary: null,
        body: file.text,
        source,
      });
    } else if (file.path === 'CONSTITUTION.md') {
      // The constitution belongs to the framework, not to the one app carrying a copy.
      drafts.push({
        name: 'hodor-constitution',
        title: 'The Hodor constitution',
        kind: 'rule',
        layer: 'repoType',
        scope: 'hodor',
        ofProject: false,
        summary: null,
        body: file.text,
        source,
      });
    } else if (/^docs\/agents\/[^/]+\.md$/.test(file.path)) {
      const base = slug(file.path.split('/').pop() ?? '');
      drafts.push({
        ...own,
        name: `${origin.prefix}-doc-${base}`,
        title: `${base} (${origin.repo})`,
        kind: 'reference',
        summary: firstHeading(file.text),
        body: file.text,
        source,
      });
    } else if (/^\.claude\/skills\/[^/]+\/SKILL\.md$/.test(file.path)) {
      const base = slug(file.path.split('/')[2] ?? '');
      const framework = base.startsWith('hodor-');
      // Whose a skill is: a framework's go with its type of repo; one the repo
      // only links to comes from a shared pack and goes to every session; one
      // kept in the repo's own files is about that repo's work.
      const place = framework
        ? { layer: 'repoType' as const, scope: 'hodor', ofProject: false }
        : file.shared
          ? { layer: 'instance' as const, scope: null, ofProject: false }
          : own;
      drafts.push({
        ...place,
        name: base,
        title: meta.name ?? base,
        kind: 'skill',
        summary: meta.description ?? null,
        body: file.text,
        source: file.extras ? `${source} (its ${file.extras} other files were not taken)` : source,
      });
    } else if (/^\.claude\/agents\/[^/]+\.md$/.test(file.path)) {
      const base = slug(file.path.split('/').pop() ?? '');
      drafts.push({
        ...own,
        name: `${origin.prefix}-agent-${base}`,
        title: meta.name ?? base,
        kind: 'agent',
        summary: meta.description ?? null,
        body: file.text,
        source,
      });
    } else if (/^\.claude\/rules\/.+\.md$/.test(file.path)) {
      const base = slug(file.path.replace(/^\.claude\/rules\//, ''));
      drafts.push({
        ...own,
        name: `${origin.prefix}-rule-${base}`,
        title: `${base} (${origin.repo})`,
        // Kept as reference: Claude Code loads these files by path as needed,
        // and giving all of them in full at start would crowd out the work.
        kind: 'reference',
        summary: meta.description ?? firstHeading(file.text),
        body: file.text,
        source,
      });
    }
  }
  return drafts;
}

function firstHeading(text: string): string | null {
  return /^#+\s+(.+)$/m.exec(text)?.[1]?.trim() ?? null;
}

/**
 * Settle a draft against the parts already held: the same text under the same
 * name is already there; the same name with other text is this repo's own
 * variant, and is kept under the repo's prefix as a part of its project.
 */
export function settle(
  draft: PartDraft,
  held: ReadonlyMap<string, string>,
  origin: KitOrigin,
): PartDraft | 'held' {
  const existing = held.get(draft.name);
  if (existing === undefined) return draft;
  if (existing.trim() === draft.body.trim()) return 'held';
  // A part already named for this repo is this repo's own text, changed since:
  // it is left for a person to revise, not overwritten here.
  if (draft.name.startsWith(`${origin.prefix}-`)) return 'held';
  const name = `${origin.prefix}-${draft.name}`;
  const again = held.get(name);
  if (again !== undefined) return 'held';
  return { ...draft, name, layer: 'project', scope: null, ofProject: true };
}
