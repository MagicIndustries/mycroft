import { describe, expect, it } from 'vitest';
import { elsewhere, lookFor, meets, shortfalls, type Runner } from './machineTools.js';
import { needsOf } from './setupReport.js';
import { packageManager, recipeFor } from './recipe.js';
import type { FolderProbe } from './repoType.js';

const folder = (files: Record<string, string>): FolderProbe => ({
  has: (path) => path in files || Object.keys(files).some((f) => f.startsWith(`${path}/`)),
  read: (path) => files[path] ?? null,
});

describe('packageManager', () => {
  it('trusts the lockfile over the packageManager field', () => {
    const pkg = JSON.stringify({ packageManager: 'yarn@4.6.0' });
    expect(packageManager(folder({ 'package.json': pkg, 'package-lock.json': '' }))).toBe('npm');
    expect(packageManager(folder({ 'package.json': pkg }))).toBe('yarn');
  });
});

describe('recipeFor', () => {
  it('has nothing for a folder that is not a repo it knows', () => {
    expect(recipeFor(folder({ 'notes.md': '' }))).toBeNull();
  });

  it('gives a Hodor app node, pnpm, the packages token and its gates', () => {
    const recipe = recipeFor(
      folder({
        'hodor.lock': '',
        'package.json': JSON.stringify({ engines: { node: '>=22' }, scripts: { test: 'vitest' } }),
        'pnpm-lock.yaml': '',
        '.npmrc': '@magicindustries:registry=https://npm.pkg.github.com',
      }),
    );
    expect(recipe?.needs.map((n) => n.tool)).toEqual(['node', 'pnpm', 'github-packages-token']);
    expect(recipe?.needs[0]).toMatchObject({ version: '>=22' });
    expect(recipe?.steps[0]).toBe('pnpm install');
    expect(recipe?.checks).toContain('pnpm test');
    expect(recipe?.checks).toContain('pnpm lint:deps');
  });

  it('gives a Tauri app Rust, and the Android tools only when it has that target', () => {
    const desktop = recipeFor(folder({ 'package.json': '{}', 'src-tauri/Cargo.toml': '' }));
    expect(desktop?.needs.map((n) => n.tool)).toEqual(['node', 'rust', 'xcode']);
    const mobile = recipeFor(
      folder({ 'package.json': '{}', 'src-tauri/Cargo.toml': '', 'src-tauri/gen/android/x': '' }),
    );
    expect(mobile?.needs.find((n) => n.tool === 'java')).toMatchObject({
      version: '17',
      optional: true,
    });
  });

  it('reads the Ruby and Unity versions from the files that pin them', () => {
    const rails = recipeFor(
      folder({
        Gemfile: '',
        'config/application.rb': '',
        '.ruby-version': '3.3.6\n',
        'bin/dev': '',
      }),
    );
    expect(rails?.needs[0]).toMatchObject({ tool: 'ruby', version: '3.3.6' });
    expect(rails?.steps).toContain('bin/dev up');
    const unity = recipeFor(
      folder({ 'ProjectSettings/ProjectVersion.txt': 'm_EditorVersion: 6000.0.32f1\n' }),
    );
    expect(unity?.needs[0]).toMatchObject({ tool: 'unity-hub', version: '6000.0.32f1' });
  });
});

describe('what a machine has', () => {
  const run: Runner = async (command, args) => {
    if (command === 'node') return 'v22.23.3';
    if (command === 'java') return 'openjdk 11.0.2 2019-01-15';
    if (command === 'ls' && args[0]?.includes('Unity')) return '6000.0.32f1\n2022.3.10f1\n';
    return null;
  };

  it('finds versions, and nothing for a tool that does not answer', async () => {
    const found = await lookFor(['node', 'java', 'rust', 'unity-hub'], run, '/home/x');
    expect(found.get('node')).toBe('22.23.3');
    expect(found.get('rust')).toBeNull();
    expect(found.get('unity-hub')).toBe('6000.0.32f1, 2022.3.10f1');
  });

  it('compares by major version, and a Unity editor exactly', () => {
    expect(meets({ tool: 'node', version: '>=22', why: '' }, '22.23.3')).toBe(true);
    expect(meets({ tool: 'java', version: '17', why: '' }, '11.0.2')).toBe(false);
    expect(meets({ tool: 'unity-hub', version: '6000.0.32f1', why: '' }, '6000.0.31f1')).toBe(
      false,
    );
    expect(meets({ tool: 'rust', why: '' }, null)).toBe(false);
  });

  it('takes a bare version as that major only, and a range as that major or later', () => {
    expect(meets({ tool: 'node', version: '22', why: '' }, '26.15.0')).toBe(false);
    expect(meets({ tool: 'node', version: '22.12.0', why: '' }, '22.24.0')).toBe(true);
    expect(meets({ tool: 'node', version: '>=22', why: '' }, '26.15.0')).toBe(true);
    expect(meets({ tool: 'java', version: '17', why: '' }, '26.0.2')).toBe(false);
  });

  it('finds a wanted major in a versioned Homebrew keg', async () => {
    const kegs: Runner = async (command) =>
      command === '/opt/homebrew/opt/node@22/bin/node' ? 'v22.24.0' : null;
    expect(await elsewhere({ tool: 'node', version: '22', why: '' }, kegs)).toEqual({
      bin: '/opt/homebrew/opt/node@22/bin',
      version: '22.24.0',
    });
    expect(await elsewhere({ tool: 'node', version: '20', why: '' }, kegs)).toBeNull();
    expect(await elsewhere({ tool: 'uv', version: '1', why: '' }, kegs)).toBeNull();
  });

  it('lets a declared need replace the one the files give for the same tool', () => {
    const recipe = {
      types: [],
      steps: [],
      checks: [],
      notes: [],
      needs: [
        { tool: 'node' as const, version: '>=22', why: 'files' },
        { tool: 'pnpm' as const, why: 'files' },
      ],
    };
    expect(needsOf(recipe, [{ tool: 'node', version: '22', why: 'declared' }])).toEqual([
      { tool: 'node', version: '22', why: 'declared' },
      { tool: 'pnpm', why: 'files' },
    ]);
  });

  it('lists the needs that are not met', async () => {
    const needs = [
      { tool: 'node' as const, version: '22', why: '' },
      { tool: 'java' as const, version: '17', why: '', optional: true },
    ];
    const short = shortfalls(needs, await lookFor(['node', 'java'], run, '/home/x'));
    expect(short).toEqual([{ need: needs[1], found: '11.0.2' }]);
  });
});
