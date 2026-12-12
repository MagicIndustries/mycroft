// Take a repo's agent setup into Mycroft as instruction parts.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/import-kit.ts \
//     <folder> <project name> <prefix> <organisation> <from> [--folder <path on this machine>] [--go]
// Without --go it lists what it would do and writes nothing. The project is
// made if it does not exist (with --folder as its folder). Parts already held
// with the same text are left alone; see src/instructions/kit.ts.
import fs from 'node:fs';
import path from 'node:path';
import { createSystemActor } from '@hodor/core';
import { authService } from '../src/auth/auth.service.js';
import { instructionPartService } from '../src/instructionPart/instructionPart.service.js';
import { draftsFromKit, settle, type KitFile } from '../src/instructions/kit.js';
import { projectService } from '../src/project/project.service.js';
import { projectFolderService } from '../src/projectFolder/projectFolder.service.js';

const args = process.argv.slice(2);
const go = args.includes('--go');
const folderAt = args.indexOf('--folder');
const projectFolder = folderAt === -1 ? null : (args[folderAt + 1] ?? null);
const [folder, projectName, prefix, organisation, from] = args;
if (!folder || !projectName || !prefix || !organisation || !from) {
  console.error(
    'usage: import-kit.ts <folder> <project> <prefix> <organisation> <from> [--folder <path>] [--go]',
  );
  process.exit(2);
}

const read = (file: string) => {
  try {
    return fs.readFileSync(path.join(folder, file), 'utf8');
  } catch {
    return null;
  }
};
const list = (dir: string): string[] => {
  try {
    return fs.readdirSync(path.join(folder, dir)).filter((name) => !name.startsWith('.'));
  } catch {
    return [];
  }
};
const walk = (dir: string): string[] =>
  list(dir).flatMap((name) => {
    const rel = `${dir}/${name}`;
    try {
      return fs.statSync(path.join(folder, rel)).isDirectory() ? walk(rel) : [rel];
    } catch {
      return [];
    }
  });

const files: KitFile[] = [];
const unreadable: string[] = [];
for (const file of [
  'CLAUDE.md',
  '.claude/CLAUDE.md',
  'AGENTS.md',
  'CONTEXT.md',
  'CONSTITUTION.md',
]) {
  const text = read(file);
  if (text !== null) files.push({ path: file, text });
}
for (const name of list('docs/agents')) {
  const text = name.endsWith('.md') ? read(`docs/agents/${name}`) : null;
  if (text !== null) files.push({ path: `docs/agents/${name}`, text });
}
for (const name of list('.claude/skills')) {
  const dir = `.claude/skills/${name}`;
  const text = read(`${dir}/SKILL.md`);
  if (text === null) {
    unreadable.push(dir);
    continue;
  }
  const shared = fs.lstatSync(path.join(folder, dir)).isSymbolicLink();
  files.push({ path: `${dir}/SKILL.md`, text, extras: walk(dir).length - 1, shared });
}
for (const name of list('.claude/agents')) {
  const text = name.endsWith('.md') ? read(`.claude/agents/${name}`) : null;
  if (text !== null) files.push({ path: `.claude/agents/${name}`, text });
}
for (const rel of walk('.claude/rules')) {
  const text = rel.endsWith('.md') ? read(rel) : null;
  if (text !== null) files.push({ path: rel, text });
}

const actor = createSystemActor((await authService.seedSystem()).user_id);
const origin = { repo: projectName, prefix, from };
const held = new Map((await instructionPartService.findLive()).map((p) => [p.name, p.body]));

let project = await projectService.findOne({ name: projectName });
if (!project && go) {
  project = await projectService.create(
    { name: projectName, description: null, organisation, assemblesInstructions: false },
    actor,
  );
  if (projectFolder)
    await projectFolderService.create(
      { project_id: project.id, path: projectFolder, label: null, machine_id: null },
      actor,
    );
  console.log(`made project ${projectName} (${project.id})`);
}

let added = 0;
let already = 0;
for (const draft of draftsFromKit(files, origin)) {
  const settled = settle(draft, held, origin);
  if (settled === 'held') {
    already += 1;
    continue;
  }
  const { ofProject, ...part } = settled;
  console.log(
    `${go ? 'add' : 'would add'} ${part.name} | ${part.kind} | ${part.layer}${part.scope ? `:${part.scope}` : ''}${ofProject ? ` | ${projectName}` : ''} | ${part.body.length} chars`,
  );
  if (go) {
    await instructionPartService.create(
      { ...part, project_id: ofProject ? (project?.id ?? null) : null },
      actor,
    );
  }
  held.set(part.name, part.body);
  added += 1;
}
for (const skipped of unreadable)
  console.log(`could not read ${skipped} (a link to files that were not copied?)`);
console.log(
  `${go ? 'added' : 'would add'} ${added}, already held ${already}, unreadable ${unreadable.length}`,
);
process.exit(0);
