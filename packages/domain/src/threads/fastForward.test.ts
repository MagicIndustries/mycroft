import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/auth.service.js', () => ({ authService: {} }));
vi.mock('../agentSession/agentSession.service.js', () => ({ agentSessionService: {} }));
vi.mock('../orchestrator/own.js', () => ({ noteOwn: vi.fn() }));
vi.mock('../project/project.service.js', () => ({ projectService: {} }));
vi.mock('../projectFolder/projectFolder.service.js', () => ({ projectFolderService: {} }));
vi.mock('../thread/thread.service.js', () => ({ threadService: {} }));
vi.mock('../threadWorktree/threadWorktree.service.js', () => ({ threadWorktreeService: {} }));
vi.mock('./tell.js', () => ({ tellThread: vi.fn() }));

const { fastForward } = await import('./mergeRelay.service.js');

// Real git in throwaway folders: a remote, the operator's checkout of it, and
// a second checkout that plays everyone else pushing.
let root: string;
const g = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    encoding: 'utf8',
  }).trim();

function commit(cwd: string, file: string, text: string) {
  writeFileSync(join(cwd, file), text);
  g(cwd, 'add', '.');
  g(cwd, 'commit', '-q', '-m', `${file}: ${text}`);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ff-'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(root, 'remote.git')]);
  execFileSync('git', ['clone', '-q', join(root, 'remote.git'), join(root, 'other')]);
  commit(join(root, 'other'), 'a.txt', 'one');
  g(join(root, 'other'), 'push', '-q', 'origin', 'HEAD:main');
  execFileSync('git', ['clone', '-q', join(root, 'remote.git'), join(root, 'mine')]);
  commit(join(root, 'other'), 'a.txt', 'two');
  g(join(root, 'other'), 'push', '-q', 'origin', 'HEAD:main');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('fastForward', () => {
  it('moves the checkout up when it is on the branch', async () => {
    const mine = join(root, 'mine');
    const moved = await fastForward(mine, 'main');
    expect(moved?.ok).toBe(true);
    expect(g(mine, 'rev-parse', 'HEAD')).toBe(g(join(root, 'other'), 'rev-parse', 'HEAD'));
    expect(await fastForward(mine, 'main')).toBeNull();
  });

  it('moves only the branch when the checkout is on another one', async () => {
    const mine = join(root, 'mine');
    g(mine, 'checkout', '-q', '-b', 'feature');
    commit(mine, 'b.txt', 'mine');
    const at = g(mine, 'rev-parse', 'HEAD');
    const moved = await fastForward(mine, 'main');
    expect(moved?.ok).toBe(true);
    expect(moved?.text).toContain('left alone');
    expect(g(mine, 'rev-parse', 'HEAD')).toBe(at);
    expect(g(mine, 'rev-parse', 'main')).toBe(g(join(root, 'other'), 'rev-parse', 'HEAD'));
  });

  it('leaves a checkout whose uncommitted changes are in the way', async () => {
    const mine = join(root, 'mine');
    writeFileSync(join(mine, 'a.txt'), 'my edit');
    const at = g(mine, 'rev-parse', 'HEAD');
    const moved = await fastForward(mine, 'main');
    expect(moved?.ok).toBe(false);
    expect(g(mine, 'rev-parse', 'HEAD')).toBe(at);
    expect(execFileSync('cat', [join(mine, 'a.txt')], { encoding: 'utf8' })).toBe('my edit');
  });

  it('leaves a checkout whose branch has commits of its own', async () => {
    const mine = join(root, 'mine');
    commit(mine, 'c.txt', 'local');
    const at = g(mine, 'rev-parse', 'HEAD');
    const moved = await fastForward(mine, 'main');
    expect(moved?.ok).toBe(false);
    expect(g(mine, 'rev-parse', 'HEAD')).toBe(at);
  });
});
