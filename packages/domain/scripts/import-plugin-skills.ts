// Take a Claude Code plugin's skills into Mycroft's library as instruction
// parts of kind `skill`, so they are loaded only when called for (the core
// takes one up by name; a worker reads the ones its order names) and not
// listed in every session's opening context.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/import-plugin-skills.ts \
//     <plugin folder> [--go]
// The skills are the ones the plugin's .claude-plugin/plugin.json lists.
// Without --go it lists what it would do and writes nothing. A skill not held
// is added, for every session (layer `instance`); one held under the same
// name with other text is revised, which keeps the old text as a version; one
// held with the same text is left alone. Where the name is already one
// project's own part, the plugin's skill is kept beside it under the
// plugin's name (mattpocock-pr). Only each skill's SKILL.md is taken.
import fs from 'node:fs';
import path from 'node:path';
import { createSystemActor } from '@hodor/core';
import { authService } from '../src/auth/auth.service.js';
import { instructionPartService } from '../src/instructionPart/instructionPart.service.js';
import { draftsFromKit, type KitFile } from '../src/instructions/kit.js';

const args = process.argv.slice(2);
const go = args.includes('--go');
const folder = args.find((a) => !a.startsWith('--'));
if (!folder) {
  console.error('usage: import-plugin-skills.ts <plugin folder> [--go]');
  process.exit(2);
}

const manifest = JSON.parse(
  fs.readFileSync(path.join(folder, '.claude-plugin', 'plugin.json'), 'utf8'),
) as { name?: string; version?: string; skills?: string[] };
const from = `plugin ${manifest.name ?? path.basename(folder)}${manifest.version ? ` ${manifest.version}` : ''}`;

const count = (dir: string): number =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .reduce((n, e) => n + (e.isDirectory() ? count(path.join(dir, e.name)) : 1), 0);

// Laid out as a repo's own skills are, so the one mapping (kit.ts) names them.
const files: KitFile[] = [];
const unreadable: string[] = [];
for (const rel of manifest.skills ?? []) {
  const dir = path.join(folder, rel);
  try {
    const text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
    files.push({
      path: `.claude/skills/${path.basename(rel)}/SKILL.md`,
      text,
      extras: count(dir) - 1,
      // From a pack kept outside any one repo: for every session.
      shared: true,
    });
  } catch {
    unreadable.push(rel);
  }
}

const actor = createSystemActor((await authService.seedSystem()).user_id);
const held = new Map((await instructionPartService.findLive()).map((p) => [p.name, p]));
const origin = { repo: manifest.name ?? path.basename(folder), prefix: 'plugin', from };

let added = 0;
let revised = 0;
let same = 0;
// The plugin's first name, for a skill whose own name is already a project's.
const prefix = (manifest.name ?? path.basename(folder)).split('-')[0] ?? 'plugin';
for (const draft of draftsFromKit(files, origin)) {
  const { ofProject: _ofProject, ...named } = draft;
  // A part of that name that is one project's own is not this skill: the
  // plugin's is kept beside it under the plugin's name.
  const taken = held.get(named.name);
  const part =
    taken && taken.layer !== 'instance' ? { ...named, name: `${prefix}-${named.name}` } : named;
  const existing = held.get(part.name);
  if (!existing) {
    console.log(`${go ? 'add' : 'would add'} ${part.name} | ${part.body.length} chars`);
    if (go) await instructionPartService.create({ ...part, project_id: null }, actor);
    added += 1;
  } else if (existing.body.trim() === part.body.trim()) {
    same += 1;
  } else if (existing.kind !== 'skill') {
    console.log(`left ${part.name}: a part of kind ${existing.kind} already has that name`);
  } else {
    console.log(
      `${go ? 'revise' : 'would revise'} ${part.name} | ${existing.body.length} -> ${part.body.length} chars`,
    );
    if (go)
      await instructionPartService.revise(
        existing.id,
        { body: part.body, summary: part.summary, source: part.source, note: `Taken from ${from}` },
        actor,
      );
    revised += 1;
  }
}
for (const skipped of unreadable) console.log(`could not read ${skipped}`);
console.log(
  `${go ? '' : 'would have: '}added ${added}, revised ${revised}, already the same ${same}, unreadable ${unreadable.length}`,
);
process.exit(0);
