import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isUntrusted, prepareWorkspace } from './workspace.js';

// Against real git, in folders made for the test: a repo with one commit and
// no remote, and a plain folder.
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'mycroft-ws-')));
const repo = join(scratch, 'repo');
const plain = join(scratch, 'plain');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' });

beforeAll(() => {
  process.env['MYCROFT_WORKSPACES'] = join(scratch, 'workspaces');
  execFileSync('mkdir', ['-p', repo, plain]);
  sh(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'hello\n');
  sh(repo, 'add', '.');
  sh(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-q', '-m', 'first');
});
afterAll(() => {
  delete process.env['MYCROFT_WORKSPACES'];
  execFileSync('rm', ['-rf', scratch]);
});

describe('where a thread works', () => {
  it('gets its own worktree and branch of a git repo, and leaves the checkout alone', async () => {
    const place = await prepareWorkspace(7, 'news', repo);
    if ('error' in place) throw new Error(place.error);
    expect(place.cwd).toBe(join(scratch, 'workspaces', 't7', 'repo'));
    expect(existsSync(join(place.cwd, 'README.md'))).toBe(true);
    expect(sh(place.cwd, 'rev-parse', '--abbrev-ref', 'HEAD').toString().trim()).toBe(
      'mycroft/t7-news',
    );
    expect(sh(repo, 'rev-parse', '--abbrev-ref', 'HEAD').toString().trim()).toBe('main');
    expect(place.brief).toContain(repo);
  });
  it('uses the same worktree the next time', async () => {
    const again = await prepareWorkspace(7, 'renamed', repo);
    if ('error' in again) throw new Error(again.error);
    expect(again.cwd).toBe(join(scratch, 'workspaces', 't7', 'repo'));
    expect(again.brief).toContain('mycroft/t7-news');
  });
  it('works in a folder that is not a repo as it is', async () => {
    expect(await prepareWorkspace(8, 'x', plain)).toEqual({ cwd: plain, brief: null });
  });
  it("knows Claude Code's trust refusal", () => {
    expect(isUntrusted('Workspace not trusted. Run `claude` in /x once')).toBe(true);
  });
});
