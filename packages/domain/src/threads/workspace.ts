import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

// Where a thread's sessions work.
//
// Every thread gets a folder of its own under one root that Mycroft owns. A
// project folder that is a git repo is not worked in directly: the thread gets
// its own worktree of it, on its own branch, inside the thread's folder. That
// does two things. The operator's checkout, and every other thread's, is left
// alone, so parallel work cannot collide in a working tree. And Claude Code's
// workspace trust is settled once: it trusts a folder when a folder above it is
// trusted (tried 2026-12-14, Claude Code 2.1.346), so trusting the root once on
// a machine covers every thread that will ever run there.
//
// This is the part that moves to the per-machine node daemon with the rest of
// session launching: the root is per machine.

const run = promisify(execFile);

// PLACEHOLDER, not measured: how long a fetch of the repo's remote may take
// before the worktree is made from what is already here.
const FETCH_TIMEOUT_MS = 30_000;

export const workspaceRoot = () =>
  process.env['MYCROFT_WORKSPACES'] || join(homedir(), '.mycroft', 'workspaces');

export interface Workspace {
  /** The folder a session is started in. */
  cwd: string;
  /** What the session is told about where it is; null when it works in the folder as it is. */
  brief: string | null;
}

async function git(repo: string, ...args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['-C', repo, ...args], { timeout: FETCH_TIMEOUT_MS });
    return stdout.trim();
  } catch {
    return null;
  }
}

/** The commit a thread's branch starts from: the remote's default branch, else what is checked out. */
async function baseOf(repo: string): Promise<string> {
  await git(repo, 'fetch', '--quiet', 'origin');
  const head = await git(repo, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
  if (head) return head;
  for (const name of ['origin/main', 'origin/master'])
    if ((await git(repo, 'rev-parse', '--verify', '--quiet', name)) !== null) return name;
  return 'HEAD';
}

export const branchName = (threadId: number, slug: string) =>
  `mycroft/t${threadId}${slug ? `-${slug}` : ''}`;

/**
 * Make ready the place a thread works on a project folder, and say where it
 * is. A folder that is the top of a git repo gets a worktree; anything else is
 * worked in as it is. An `error` is git's own words.
 */
export async function prepareWorkspace(
  threadId: number,
  slug: string,
  folder: string,
): Promise<Workspace | { error: string }> {
  const top = await git(folder, 'rev-parse', '--show-toplevel');
  if (top === null || top !== folder) return { cwd: folder, brief: null };

  const home = join(workspaceRoot(), `t${threadId}`);
  const cwd = join(home, basename(folder));
  const branch = branchName(threadId, slug);
  if (!existsSync(cwd)) {
    await mkdir(home, { recursive: true });
    const base = await baseOf(folder);
    try {
      await run('git', ['-C', folder, 'worktree', 'add', '-b', branch, cwd, base]);
    } catch (error) {
      const detail = error as { stderr?: string; message?: string };
      return { error: (detail.stderr || detail.message || String(error)).trim() };
    }
  }
  const on = (await git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD')) ?? branch;
  return {
    cwd,
    brief: [
      `You are working in ${cwd}, a git worktree made for this thread of work, on the branch ${on}.`,
      `The operator's own checkout of this repo is at ${folder}: do not change anything there.`,
      'This worktree is a fresh checkout: dependencies are not installed, and files git does not track (such as .env) are not here. Set up what the work needs, and say so plainly if something you need is missing.',
      'Commit your work on this branch. Do not push, merge or open a pull request unless you are asked to.',
    ].join('\n'),
  };
}

/** Claude Code's refusal to start in a folder it has not been told to trust. */
export const isUntrusted = (out: string) => /Workspace not trusted/i.test(out);

export const trustAdvice = () =>
  `Claude Code on this machine has not been told to trust Mycroft's workspace folder. Run \`claude\` once in ${workspaceRoot()} and accept the trust prompt; that covers every thread from then on. Then say /go.`;
