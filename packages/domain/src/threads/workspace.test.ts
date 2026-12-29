import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addRepo, inTurn, isRepo, isUntrusted, prepareWorkspace, remoteSlug } from './workspace.js';

// Against real git, in folders made for the test: a repo with one commit and
// no remote, and a plain folder.
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'mycroft-ws-')));
const repo = join(scratch, 'repo');
const plain = join(scratch, 'plain');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' });

beforeAll(() => {
  process.env['MYCROFT_WORKSPACES'] = join(scratch, 'workspaces');
  process.env['MYCROFT_REPOS'] = join(scratch, 'repos');
  execFileSync('mkdir', ['-p', repo, plain]);
  sh(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'hello\n');
  sh(repo, 'add', '.');
  sh(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-q', '-m', 'first');
});
afterAll(() => {
  delete process.env['MYCROFT_WORKSPACES'];
  delete process.env['MYCROFT_REPOS'];
  execFileSync('rm', ['-rf', scratch]);
});

describe('where a thread works', () => {
  it('gets its own worktree and branch of a git repo, and leaves the checkout alone', async () => {
    const place = await prepareWorkspace(7, 'news', repo);
    if ('error' in place) throw new Error(place.error);
    expect(place.cwd).toBe(join(scratch, 'workspaces', 't7'));
    const tree = join(place.cwd, 'repo');
    expect(existsSync(join(tree, 'README.md'))).toBe(true);
    expect(sh(tree, 'rev-parse', '--abbrev-ref', 'HEAD').toString().trim()).toBe('mycroft/t7-news');
    expect(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD').toString().trim()).toBe('main');
    expect(place.brief).toContain(repo);
    // The branch and the worktree belong to Mycroft's own clone, not the checkout.
    expect(sh(repo, 'branch', '--list', 'mycroft/*').toString().trim()).toBe('');
    expect(sh(repo, 'worktree', 'list').toString().trim().split('\n')).toHaveLength(1);
    expect(existsSync(join(scratch, 'repos', 'local', 'repo.git'))).toBe(true);
  });
  it('names its clone of a repo after the remote', () => {
    expect(remoteSlug('git@github.com:emagineer-tech/embricks.git')).toBe(
      'emagineer-tech/embricks',
    );
    expect(remoteSlug('https://github.com/MagicIndustries/mycroft.git')).toBe(
      'MagicIndustries/mycroft',
    );
    expect(remoteSlug('/tmp/somewhere')).toBe('tmp/somewhere');
  });
  it('uses the same worktree the next time', async () => {
    const again = await prepareWorkspace(7, 'renamed', repo);
    if ('error' in again) throw new Error(again.error);
    expect(again.cwd).toBe(join(scratch, 'workspaces', 't7'));
    expect(again.brief).toContain('mycroft/t7-news');
  });
  it('starts in the thread folder and points at a project folder that is not a repo', async () => {
    const place = await prepareWorkspace(8, 'x', plain);
    if ('error' in place) throw new Error(place.error);
    expect(place.cwd).toBe(join(scratch, 'workspaces', 't8'));
    expect(place.brief).toContain(plain);
  });
  it('gives a thread with no project an empty folder of its own', async () => {
    const place = await prepareWorkspace(9, 'x', null);
    if ('error' in place) throw new Error(place.error);
    expect(place.cwd).toBe(join(scratch, 'workspaces', 't9'));
    expect(existsSync(place.cwd)).toBe(true);
    expect(place.brief).toContain('No repo');
  });
  it('tells a thread the operator started to plan separate pieces, and a split-out one not', async () => {
    const top = await prepareWorkspace(10, 'x', null);
    if ('error' in top) throw new Error(top.error);
    expect(top.brief).toContain('propose_plan');
    const step = await prepareWorkspace(11, 'x', null, 10);
    if ('error' in step) throw new Error(step.error);
    expect(step.brief).not.toContain('propose_plan');
  });
  it('brings a repo into a thread that started with none, and finds it again', async () => {
    const added = await addRepo(9, 'x', repo);
    if ('error' in added) throw new Error(added.error);
    expect(added.tree).toBe(join(scratch, 'workspaces', 't9', 'repo'));
    expect(sh(added.tree, 'rev-parse', '--abbrev-ref', 'HEAD').toString().trim()).toBe(
      'mycroft/t9-x',
    );
    const again = await addRepo(9, 'other', repo);
    if ('error' in again) throw new Error(again.error);
    expect(again.told[0]).toContain('mycroft/t9-x');
  });
  it('tells a repo from a plain folder', async () => {
    expect(await isRepo(repo)).toBe(true);
    expect(await isRepo(plain)).toBe(false);
  });
  it("knows Claude Code's trust refusal", () => {
    expect(isUntrusted('Workspace not trusted. Run `claude` in /x once')).toBe(true);
  });
});

describe('work queued one at a time under a key', () => {
  it('runs in the order asked, each after the last has finished', async () => {
    const seen: string[] = [];
    const step = (name: string, ms: number) => () =>
      new Promise<string>((done) =>
        setTimeout(() => {
          seen.push(name);
          done(name);
        }, ms),
      );
    const results = await Promise.all([
      inTurn('k', step('slow', 20)),
      inTurn('k', step('fast', 0)),
      inTurn('other', step('apart', 5)),
    ]);
    expect(results).toEqual(['slow', 'fast', 'apart']);
    expect(seen).toEqual(['apart', 'slow', 'fast']);
  });
  it('carries on after a piece of work fails', async () => {
    const failed = inTurn('f', () => Promise.reject(new Error('no')));
    const next = inTurn('f', () => Promise.resolve('yes'));
    await expect(failed).rejects.toThrow('no');
    await expect(next).resolves.toBe('yes');
  });
});
