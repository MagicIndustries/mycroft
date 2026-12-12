import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { probeFolder } from './folderProbe.js';
import { lookFor, shortfalls, type Runner } from './machineTools.js';
import { recipeFor } from './recipe.js';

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

const run: Runner = async (command, args) => {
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
}

/** The set-up report for a folder on this machine; null when no routine applies to it. */
export async function setupReport(folder: string): Promise<SetupReport | null> {
  const recipe = recipeFor(probeFolder(folder));
  if (!recipe) return null;
  const found = await lookFor(
    recipe.needs.map((need) => need.tool),
    run,
    homedir(),
  );
  const say = ({ need, found: has }: ReturnType<typeof shortfalls>[number]) =>
    `${need.tool}${need.version ? ` ${need.version}` : ''} (${need.why})${
      has === null ? ': not found' : `: found ${has === true ? 'it, version unknown' : has}`
    }`;
  const short = shortfalls(recipe.needs, found);
  return {
    folder,
    types: recipe.types,
    steps: recipe.steps,
    checks: recipe.checks,
    notes: recipe.notes,
    missing: short.filter((s) => !s.need.optional).map(say),
    missingOptional: short.filter((s) => s.need.optional).map(say),
  };
}

/** The report as plain text, for a session or a terminal. */
export function reportText(report: SetupReport | null, folder: string): string {
  if (!report)
    return `${folder}: nothing to set up. It is not a kind of repo Mycroft has a routine for.`;
  const list = (title: string, items: string[]) =>
    items.length ? [`${title}:`, ...items.map((item) => `  - ${item}`)] : [];
  return [
    `${report.folder} (${report.types.join(', ')})`,
    ...(report.missing.length + report.missingOptional.length === 0
      ? ['This machine has everything the routine needs.']
      : []),
    ...list('Missing on this machine', report.missing),
    ...list('Missing, needed for only some of its work', report.missingOptional),
    ...list('To set up', report.steps),
    ...list('To check it worked', report.checks),
    ...list('Notes', report.notes),
  ].join('\n');
}
