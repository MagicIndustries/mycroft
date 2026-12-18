// How to make a checkout of each type of repo runnable. Pure: the recipe is
// worked out from the files in the folder. What it needs of a machine is named
// as tools, which machineTools.ts can look for. The routines come from the
// survey in docs/repo-setup.md; a project's own exceptions are not here.

import { detectRepoTypes, type FolderProbe, type RepoType } from './repoType.js';

export const TOOLS = [
  'node',
  'pnpm',
  'npm',
  'yarn',
  'github-packages-token',
  'docker',
  'postgres',
  'ruby',
  'bundler',
  'rust',
  'xcode',
  'cocoapods',
  'java',
  'android-sdk',
  'adb',
  'uv',
  'unity-hub',
] as const;
export type Tool = (typeof TOOLS)[number];

export interface Need {
  tool: Tool;
  /**
   * The version asked for, when one is: a bare number ("22", "22.12.0") means
   * that major and no other; a range (">=22") means that major or later.
   */
  version?: string;
  why: string;
  /** True when only some of the repo's work needs it (a phone build, say). */
  optional?: boolean;
}

export interface Recipe {
  types: RepoType[];
  needs: Need[];
  /** What to run, in order, from the folder. */
  steps: string[];
  /** How to tell it worked. */
  checks: string[];
  notes: string[];
}

const firstLine = (text: string | null) => text?.split('\n')[0]?.trim() || undefined;

function packageJson(probe: FolderProbe): Record<string, unknown> | null {
  try {
    return JSON.parse(probe.read('package.json') ?? '') as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** The package manager the lockfile says, which is trusted over the `packageManager` field. */
export function packageManager(probe: FolderProbe): 'pnpm' | 'npm' | 'yarn' {
  if (probe.has('pnpm-lock.yaml')) return 'pnpm';
  if (probe.has('package-lock.json')) return 'npm';
  if (probe.has('yarn.lock')) return 'yarn';
  const named = String(packageJson(probe)?.['packageManager'] ?? '');
  if (named.startsWith('pnpm')) return 'pnpm';
  if (named.startsWith('yarn')) return 'yarn';
  return 'npm';
}

function nodeVersion(probe: FolderProbe): string | undefined {
  const pinned = firstLine(probe.read('.nvmrc')) ?? firstLine(probe.read('.node-version'));
  if (pinned) return pinned.replace(/^v/, '');
  const engines = packageJson(probe)?.['engines'] as { node?: string } | undefined;
  return engines?.node;
}

/** The recipe for a folder, or null when it is not a kind of repo with a routine. */
export function recipeFor(probe: FolderProbe): Recipe | null {
  const types = detectRepoTypes(probe);
  if (types.length === 0) return null;
  const needs: Need[] = [];
  const steps: string[] = [];
  const checks: string[] = [];
  const notes: string[] = [];
  const need = (item: Need) => {
    if (!needs.some((n) => n.tool === item.tool)) needs.push(item);
  };
  const pkg = packageJson(probe);
  const scripts = (pkg?.['scripts'] ?? {}) as Record<string, string>;
  const has = (type: RepoType) => types.includes(type);

  if (has('node')) {
    const pm = packageManager(probe);
    const version = nodeVersion(probe);
    need({ tool: 'node', ...(version ? { version } : {}), why: 'runs the code and its tools' });
    if (pm !== 'npm') need({ tool: pm, why: 'the lockfile is its' });
    if (/@magicindustries:registry|npm\.pkg\.github\.com/.test(probe.read('.npmrc') ?? ''))
      need({
        tool: 'github-packages-token',
        why: 'private packages are installed from GitHub Packages',
      });
    steps.push(`${pm} install`);
    if (scripts['test']) checks.push(`${pm} ${pm === 'npm' ? 'run ' : ''}test`);
  }

  if (has('hodor')) {
    if (probe.has('docker-compose.yml') || probe.has('compose.yaml'))
      need({ tool: 'docker', why: 'its database runs from the compose file', optional: true });
    steps.push(
      'make sure Postgres is reachable and `.env` names it',
      'pnpm db:migrate (or the project’s seed)',
      'pnpm dev',
    );
    checks.push('pnpm typecheck', 'pnpm lint', 'pnpm lint:deps', 'open it in a browser');
  }

  if (has('expo')) {
    need({ tool: 'java', version: '17', why: 'Android builds', optional: true });
    need({ tool: 'android-sdk', why: 'Android builds', optional: true });
    need({ tool: 'adb', why: 'running on an Android device', optional: true });
    need({ tool: 'xcode', why: 'iOS builds', optional: true });
    need({ tool: 'cocoapods', why: 'iOS builds', optional: true });
    steps.push(
      'npx expo start (JavaScript only)',
      'npx expo run:android, or npx expo run:ios, for a native build',
    );
    if (!probe.has('ios') && !probe.has('android'))
      notes.push('No native folders are kept in the repo: the first native run generates them.');
  }

  if (has('tauri')) {
    need({ tool: 'rust', why: 'the Tauri shell is Rust' });
    need({ tool: 'xcode', why: 'the macOS toolchain Tauri builds with' });
    steps.push('npm run tauri dev', 'npm run tauri build (to bundle)');
    checks.push('cargo test (in src-tauri)');
    if (probe.has('src-tauri/gen/android')) {
      need({ tool: 'java', version: '17', why: 'its Android target', optional: true });
      need({ tool: 'android-sdk', why: 'its Android target', optional: true });
      notes.push('It has an Android target: that also needs Rust’s Android targets from rustup.');
    }
  }

  if (has('ruby')) {
    const version = firstLine(probe.read('.ruby-version'));
    need({ tool: 'ruby', ...(version ? { version } : {}), why: 'runs the code' });
    need({ tool: 'bundler', why: 'installs the gems' });
    steps.push('bundle install');
    if (has('rails')) {
      if (probe.has('compose.yaml') || probe.has('docker-compose.yml'))
        need({ tool: 'docker', why: 'its backing services run from the compose file' });
      steps.push(probe.has('bin/dev') ? 'bin/dev up' : 'bin/rails server');
      checks.push('bundle exec rspec');
    }
  }

  if (has('python')) {
    need({ tool: 'uv', why: 'installs Python and the dependencies' });
    steps.push('uv sync');
    if (probe.has('.env.example')) steps.push('cp .env.example .env (then fill it in)');
    checks.push('uv run pytest');
  }

  if (has('unity')) {
    const version = /m_EditorVersion:\s*(\S+)/.exec(
      probe.read('ProjectSettings/ProjectVersion.txt') ?? '',
    )?.[1];
    need({
      tool: 'unity-hub',
      ...(version ? { version } : {}),
      why: 'the exact editor version the project was saved with',
    });
    steps.push('add the project in Unity Hub and let it import');
    notes.push('Builds have been run in Unity Cloud Build, not on a developer machine.');
  }

  return { types, needs, steps, checks, notes };
}
