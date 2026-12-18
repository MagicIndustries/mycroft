// What a machine has of the tools the recipes name. Looking is done through a
// runner that is passed in, so the logic is tested without running anything,
// and so a remote node can later answer for itself.

import type { Need, Tool } from './recipe.js';

/** Run a command and give its output, or null when it fails or is not there. */
export type Runner = (command: string, args: string[]) => Promise<string | null>;

/** What was found for a tool: its version, `true` when present without one, or null when absent. */
export type Found = string | true | null;

const version = (text: string | null): Found => {
  if (text === null) return null;
  return /\d+(\.\d+)+/.exec(text)?.[0] ?? true;
};

const LOOK: Record<Tool, (run: Runner, home: string) => Promise<Found>> = {
  node: async (run) => version(await run('node', ['--version'])),
  pnpm: async (run) => version(await run('pnpm', ['--version'])),
  npm: async (run) => version(await run('npm', ['--version'])),
  yarn: async (run) => version(await run('yarn', ['--version'])),
  'github-packages-token': async (run, home) =>
    /npm\.pkg\.github\.com\/:_authToken=\S+/.test((await run('cat', [`${home}/.npmrc`])) ?? '')
      ? true
      : null,
  docker: async (run) => version(await run('docker', ['--version'])),
  postgres: async (run) => version(await run('postgres', ['--version'])),
  ruby: async (run) => version(await run('ruby', ['--version'])),
  bundler: async (run) => version(await run('bundle', ['--version'])),
  rust: async (run) => version(await run('rustc', ['--version'])),
  xcode: async (run) => version(await run('xcodebuild', ['-version'])),
  cocoapods: async (run) => version(await run('pod', ['--version'])),
  java: async (run) => version(await run('java', ['--version'])),
  'android-sdk': async (run, home) =>
    (await run('ls', [`${home}/Library/Android/sdk/platforms`])) ? true : null,
  adb: async (run) => version(await run('adb', ['--version'])),
  uv: async (run) => version(await run('uv', ['--version'])),
  // Editors installed through the Hub, as a list of versions.
  'unity-hub': async (run) => {
    const editors = await run('ls', ['/Applications/Unity/Hub/Editor']);
    return editors?.trim() ? editors.trim().split(/\s+/).join(', ') : null;
  },
};

/** Look for each tool once. */
export async function lookFor(
  tools: readonly Tool[],
  run: Runner,
  home: string,
): Promise<Map<Tool, Found>> {
  const found = new Map<Tool, Found>();
  for (const tool of new Set(tools)) found.set(tool, await LOOK[tool](run, home));
  return found;
}

const major = (text: string) => Number(/\d+/.exec(text)?.[0]);

/**
 * Whether what was found meets a need, by major number only, which is as much
 * as `.nvmrc`, `engines` and a JDK number say. A bare version asks for that
 * major exactly, because the next one is where things break (Node 26 fails
 * tests that pass on 22; Gradle 8 does not run on JDK 26). A range (">=22")
 * asks for that major or later. A Unity editor must match exactly.
 */
export function meets(need: Need, found: Found): boolean {
  if (found === null) return false;
  if (!need.version || found === true) return true;
  if (need.tool === 'unity-hub') return found.split(', ').includes(need.version);
  const wanted = major(need.version);
  if (Number.isNaN(wanted)) return true;
  return /^\s*v?\d/.test(need.version) ? major(found) === wanted : major(found) >= wanted;
}

/**
 * Where else on a machine a wanted major of a tool may be, beside the one on
 * PATH: Homebrew's versioned kegs. The folder to put first on PATH, and the
 * version found there, or null.
 */
export async function elsewhere(
  need: Need,
  run: Runner,
): Promise<{ bin: string; version: string } | null> {
  if (!need.version) return null;
  const wanted = major(need.version);
  if (Number.isNaN(wanted)) return null;
  const keg = { node: 'node', java: 'openjdk', postgres: 'postgresql', ruby: 'ruby' }[
    need.tool as string
  ];
  if (!keg) return null;
  const command = { node: 'node', java: 'java', postgres: 'postgres', ruby: 'ruby' }[
    need.tool as string
  ] as string;
  for (const prefix of ['/opt/homebrew/opt', '/usr/local/opt']) {
    const bin = `${prefix}/${keg}@${wanted}/bin`;
    const found = version(await run(`${bin}/${command}`, ['--version']));
    if (typeof found === 'string' && meets(need, found)) return { bin, version: found };
  }
  return null;
}

export interface Shortfall {
  need: Need;
  found: Found;
}

/** The needs a machine does not meet. */
export function shortfalls(needs: readonly Need[], found: ReadonlyMap<Tool, Found>): Shortfall[] {
  return needs
    .map((need) => ({ need, found: found.get(need.tool) ?? null }))
    .filter(({ need, found: has }) => !meets(need, has));
}
