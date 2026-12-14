import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

// Where a thread's sessions work.
//
// Every thread gets a folder of its own under one root that Mycroft owns, and
// its session is started in that folder. The folder is a plain one, not a
// repo. A repo the work needs is brought in beside it as a worktree on the
// thread's own branch, so the operator's checkout and every other thread's are
// left alone and parallel work cannot collide in a working tree.
//
// Starting in the plain folder is what settles Claude Code's workspace trust
// once per machine (tried 2026-12-15, Claude Code 2.1.346). A plain folder is
// trusted when a folder above it is, so trusting the root covers every thread.
// A worktree is different: its trust follows the repo's main checkout, so a
// session started inside one, or given one with --add-dir, is refused unless
// that checkout was trusted by hand. As a folder under the session's own, the
// worktree needs neither.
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
  /** What the session is told about where it is. */
  brief: string;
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
 * Make ready the place a thread works, and say where it is. The session
 * starts in the thread's own folder. A project folder that is the top of a git
 * repo is brought in as a worktree; one that is not a repo is only pointed at.
 * An `error` is git's own words.
 */
export async function prepareWorkspace(
  threadId: number,
  slug: string,
  folder: string | null,
): Promise<Workspace | { error: string }> {
  const cwd = join(workspaceRoot(), `t${threadId}`);
  await mkdir(cwd, { recursive: true });
  const home = `You are working in ${cwd}, a folder Mycroft made for this thread of work.`;
  const noRepo =
    'If the work turns out to need a repo that is not here, say which one and stop there: Mycroft brings repos into this folder, you do not clone them yourself.';
  if (folder === null)
    return { cwd, brief: [home, 'No repo has been brought into it.', noRepo].join('\n') };

  const top = await git(folder, 'rev-parse', '--show-toplevel');
  if (top === null || top !== folder)
    return {
      cwd,
      brief: [home, `The project's files are in ${folder}, which is not a git repo.`].join('\n'),
    };

  const name = basename(folder);
  const tree = join(cwd, name);
  const branch = branchName(threadId, slug);
  if (!existsSync(tree)) {
    const base = await baseOf(folder);
    try {
      await run('git', ['-C', folder, 'worktree', 'add', '-b', branch, tree, base]);
    } catch (error) {
      const detail = error as { stderr?: string; message?: string };
      return { error: (detail.stderr || detail.message || String(error)).trim() };
    }
  }
  const on = (await git(tree, 'rev-parse', '--abbrev-ref', 'HEAD')) ?? branch;
  return {
    cwd,
    brief: [
      home,
      `The repo ${name} is in ./${name}, a git worktree made for this thread, on the branch ${on}. Read ./${name}/CLAUDE.md first if there is one, and follow it for work in that repo.`,
      `The operator's own checkout of this repo is at ${folder}: do not change anything there.`,
      'The worktree is a fresh checkout: dependencies are not installed, and files git does not track (such as .env) are not here. Set up what the work needs, and say so plainly if something you need is missing.',
      'Commit your work on that branch. Do not push, merge or open a pull request unless you are asked to.',
      noRepo,
    ].join('\n'),
  };
}

/** Claude Code's refusal to start in a folder it has not been told to trust. */
export const isUntrusted = (out: string) => /Workspace not trusted/i.test(out);

export const trustAdvice = () =>
  `Claude Code on this machine has not been told to trust Mycroft's workspace folder. Run \`claude\` once in ${workspaceRoot()} and accept the trust prompt; that covers every thread from then on. Then say /go.`;
