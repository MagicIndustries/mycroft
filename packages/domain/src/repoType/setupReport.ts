import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { probeFolder } from './folderProbe.js';
import { elsewhere, lookFor, shortfalls, type Runner } from './machineTools.js';
import { recipeFor, type Need, type Recipe } from './recipe.js';

// What a folder needs to be runnable, and what this machine lacks for it.
// Reads this machine's disk and runs version commands on it; a remote node
// will have to answer for itself.

// PLACEHOLDER, not measured: how long one version command may take.
const LOOK_TIMEOUT_MS = 10_000;

let loginPath: Promise<string> | null = null;
/** The PATH a person's own shell has, which is what a session started in a terminal sees. */
function userPath(): Promise<string> {
  loginPath ??= new Promise((resolve) => {
    execFile(
      process.env['SHELL'] ?? '/bin/zsh',
      ['-lc', 'printf %s "$PATH"'],
      { timeout: LOOK_TIMEOUT_MS },
      (error, stdout) => resolve(error || !stdout ? (process.env['PATH'] ?? '') : stdout),
    );
  });
  return loginPath;
}

/** Run a command on this machine with the PATH a person's own shell has. */
export const runHere: Runner = async (command, args) => {
  const PATH = await userPath();
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      { timeout: LOOK_TIMEOUT_MS, env: { ...process.env, PATH } },
      (error, stdout, stderr) => resolve(error ? null : stdout || stderr),
    );
  });
};

export interface SetupReport {
  folder: string;
  types: string[];
  steps: string[];
  checks: string[];
  notes: string[];
  /** What this machine lacks, in words. */
  missing: string[];
  /** As `missing`, for things only some of the repo's work needs. */
  missingOptional: string[];
  /** A wanted version that is on this machine but not the one on PATH, and how to use it. */
  use: string[];
}

/**
 * What a repo needs: what was declared for it, then what its files say. A
 * declared need replaces a detected one for the same tool, because the files
 * often say less than is true (`engines: >=22` on a repo that fails on 26).
 */
export function needsOf(recipe: Recipe | null, declared: readonly Need[]): Need[] {
  const named = new Set(declared.map((need) => need.tool));
  return [...declared, ...(recipe?.needs ?? []).filter((need) => !named.has(need.tool))];
}

/**
 * The set-up report for a folder on this machine; null when no routine applies
 * to it and nothing was declared for it.
 */
export async function setupReport(
  folder: string,
  declared: readonly Need[] = [],
  run: Runner = runHere,
): Promise<SetupReport | null> {
  const recipe = recipeFor(probeFolder(folder));
  if (!recipe && declared.length === 0) return null;
  const needs = needsOf(recipe, declared);
  const found = await lookFor(
    needs.map((need) => need.tool),
    run,
    homedir(),
  );
  const say = ({ need, found: has }: ReturnType<typeof shortfalls>[number]) =>
    `${need.tool}${need.version ? ` ${need.version}` : ''} (${need.why})${
      has === null ? ': not found' : `: found ${has === true ? 'it, version unknown' : has}`
    }`;
  const short = [];
  const use: string[] = [];
  for (const item of shortfalls(needs, found)) {
    const other = await elsewhere(item.need, run);
    if (other)
      use.push(
        `${item.need.tool} ${other.version} is in ${other.bin} (the one on PATH is ${item.found === null ? 'absent' : String(item.found)}). For every command in this repo, put it first: export PATH=${other.bin}:$PATH`,
      );
    else short.push(item);
  }
  return {
    folder,
    types: recipe?.types ?? [],
    steps: recipe?.steps ?? [],
    checks: recipe?.checks ?? [],
    notes: recipe?.notes ?? [],
    missing: short.filter((s) => !s.need.optional).map(say),
    missingOptional: short.filter((s) => s.need.optional).map(say),
    use,
  };
}

/** The report as plain text, for a session or a terminal. */
export function reportText(report: SetupReport | null, folder: string): string {
  if (!report)
    return `${folder}: nothing to set up. It is not a kind of repo Mycroft has a routine for.`;
  const list = (title: string, items: string[]) =>
    items.length ? [`${title}:`, ...items.map((item) => `  - ${item}`)] : [];
  return [
    `${report.folder}${report.types.length ? ` (${report.types.join(', ')})` : ''}`,
    ...(report.missing.length + report.missingOptional.length === 0
      ? ['This machine has everything the routine needs.']
      : []),
    ...list('Use this version, not the default', report.use),
    ...list(
      'Missing on this machine: install it, or say plainly that you could not',
      report.missing,
    ),
    ...list('Missing, needed for only some of its work', report.missingOptional),
    ...list('To set up', report.steps),
    ...list('To check it worked', report.checks),
    ...list('Notes', report.notes),
  ].join('\n');
}
