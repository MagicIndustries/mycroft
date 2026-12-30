import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { mycroftHome } from '../home.js';

// Where a thread's sessions work.
//
// Every thread gets a folder of its own under one root that Mycroft owns, and
// its session is started in that folder. The folder is a plain one, not a
// repo. A repo the work needs is brought in beside it as a worktree on the
// thread's own branch. The worktree is of Mycroft's own clone of the repo
// (see ownClone), never of the operator's checkout, so that checkout gains no
// branches or worktrees and parallel work cannot collide in a working tree.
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
export const FETCH_TIMEOUT_MS = 30_000;

// PLACEHOLDER, not measured: how long the first clone of a repo may take.
const CLONE_TIMEOUT_MS = 10 * 60 * 1000;

/** Where Mycroft keeps its own clone of each repo, apart from the operator's checkouts. */
export const reposRoot = () => process.env['MYCROFT_REPOS'] || join(mycroftHome(), 'repos');

/** `owner/name` from a remote's address, or null when it has no such shape. */
export function remoteSlug(url: string): string | null {
  const hit = /[:/]([^/:]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url.trim());
  return hit ? `${hit[1]}/${hit[2]}` : null;
}

/**
 * Mycroft's own clone of the repo an operator's checkout is of, made the first
 * time it is wanted and fetched each time after. Threads branch from this, so
 * that their branches and worktrees are never written into the operator's
 * checkout, which stays as they left it. It is cloned from the checkout's
 * remote; when the remote cannot be reached, from the checkout itself, which
 * only reads it. An `error` is git's own words.
 */
export async function ownClone(folder: string): Promise<{ path: string } | { error: string }> {
  const remote = await git(folder, 'remote', 'get-url', 'origin');
  const path = join(
    reposRoot(),
    `${(remote && remoteSlug(remote)) ?? `local/${basename(folder)}`}.git`,
  );
  if (!existsSync(path)) {
    await mkdir(join(path, '..'), { recursive: true });
    let cloned = false;
    for (const from of remote ? [remote, folder] : [folder]) {
      try {
        await run('git', ['clone', '--bare', from, path], { timeout: CLONE_TIMEOUT_MS });
        cloned = true;
        break;
      } catch (error) {
        if (from === folder) {
          const detail = error as { stderr?: string; message?: string };
          return { error: (detail.stderr || detail.message || String(error)).trim() };
        }
      }
    }
    if (!cloned) return { error: `could not clone ${basename(folder)}` };
    // A bare clone keeps no remote-tracking branches unless told to.
    if (remote) await git(path, 'remote', 'set-url', 'origin', remote);
    await git(path, 'config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*');
  }
  await git(path, 'fetch', '--quiet', '--prune', 'origin');
  await git(path, 'remote', 'set-head', 'origin', '--auto');
  return { path };
}

export const workspaceRoot = () =>
  process.env['MYCROFT_WORKSPACES'] || join(mycroftHome(), 'workspaces');

export interface Workspace {
  /** The folder a session is started in. */
  cwd: string;
  /** What the session is told about where it is. */
  brief: string;
  /** Whether the repo's worktree was made by this call, not found already there. */
  made?: boolean;
}

export async function git(repo: string, ...args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['-C', repo, ...args], { timeout: FETCH_TIMEOUT_MS });
    return stdout.trim();
  } catch {
    return null;
  }
}

/** The commit a thread's branch starts from: the remote's default branch, else what is checked out. */
export async function baseOf(repo: string): Promise<string> {
  await git(repo, 'fetch', '--quiet', 'origin');
  const head = await git(repo, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
  if (head) return head;
  for (const name of ['origin/main', 'origin/master'])
    if ((await git(repo, 'rev-parse', '--verify', '--quiet', name)) !== null) return name;
  return 'HEAD';
}

// A trial instance names its branches so nobody takes one for real work
// (MYCROFT_BRANCH_PREFIX; unset everywhere else, where a branch is mycroft/…).
export const branchName = (threadId: number, slug: string) =>
  `${process.env['MYCROFT_BRANCH_PREFIX'] || 'mycroft/'}t${threadId}${slug ? `-${slug}` : ''}`;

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
  /** The thread this one split out of and is waited on by, when there is one. */
  waitedOnBy: number | null = null,
  /** Whether to say how work is laid out in parts: never to one already given a single piece. */
  inParts: boolean = waitedOnBy === null,
): Promise<Workspace | { error: string }> {
  const cwd = join(workspaceRoot(), `t${threadId}`);
  await mkdir(cwd, { recursive: true });
  const home = `You are working in ${cwd}, a folder Mycroft made for this thread of work.`;
  const parts = inParts ? [IN_PARTS] : [];
  if (folder === null)
    return {
      cwd,
      brief: [home, 'No repo has been brought into it.', MORE_REPOS, ...parts, HOW_IT_SHOWS].join(
        '\n',
      ),
    };

  const top = await git(folder, 'rev-parse', '--show-toplevel');
  if (top === null || top !== folder)
    return {
      cwd,
      brief: [
        home,
        `The project's files are in ${folder}, which is not a git repo.`,
        MORE_REPOS,
        ...parts,
        HOW_IT_SHOWS,
      ].join('\n'),
    };

  const added = await addRepo(threadId, slug, folder, waitedOnBy);
  if ('error' in added) return added;
  return {
    cwd,
    brief: [home, ...added.told, MORE_REPOS, ...parts, HOW_IT_SHOWS].join('\n'),
    made: added.made,
  };
}

// The last piece of work queued for each key; the next one waits for it.
const turns = new Map<string, Promise<unknown>>();
/** Run `work` after everything already queued under `key` has finished, whatever became of it. */
export function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const next = (turns.get(key) ?? Promise.resolve()).then(work, work);
  turns.set(key, next);
  void next.then(
    () => turns.get(key) === next && turns.delete(key),
    () => turns.get(key) === next && turns.delete(key),
  );
  return next;
}

// The console draws what a session says to the operator as markdown
// (client ui/Markdown.tsx). A session is told so, or it would not know that a
// diagram or a formula is worth writing.
const HOW_IT_SHOWS =
  'What you say to the operator is shown as rendered markdown. Headings, lists, tables, code blocks, maths ($…$ and $$…$$) and mermaid diagrams (a fenced block marked mermaid) all display. Use a table for a comparison, and a diagram for a flow or a structure, when it says the thing better than a paragraph would, and not otherwise.';

// Thread 188, 2026-12-26: asked to do every embricks ticket and open one pull
// request, its session did them one after another. Nothing had told it about
// plans (only an ask across repos was), and Claude Code shows Mycroft's tools
// by name until one is looked up. Told to every thread the operator starts;
// a step or split-out thread was given one piece already.
const IN_PARTS =
  "When the work is several pieces that can be done apart (several tickets, issues or separate changes), do not do them one after another here: lay them out with Mycroft's propose_plan tool (look up its description first), one step per piece, so each runs in a thread of its own at the same time. A piece that needs another's result names it in depends_on. When one combined result is asked for, such as a single pull request, set combined to true in propose_plan and say so in its reason: when every step is done you are woken once, and then you put the parts together (each step's work is on its own branch of the same clone), commit them on your branch and report_result: Mycroft pushes it, opens the one pull request and has it checked. Steps whose work you take in are not given pull requests of their own.";

const MORE_REPOS =
  "If the work needs another repo or folder from this machine, call list_repos and then bring_repo: Mycroft puts a worktree of it in this folder. Do not clone repos yourself and do not work in the operator's own checkouts.";

/**
 * Bring a repo into a thread's folder as a worktree on the thread's branch,
 * or find the one already there. `told` is what a session needs to know of it.
 */
export async function addRepo(
  threadId: number,
  slug: string,
  folder: string,
  /**
   * The thread that waits on this one. Its branch of the same repo is where
   * this one's branch starts, so the work it split out of is there to build
   * on. A thread nothing waits on starts from the repo's default branch.
   */
  waitedOnBy: number | null = null,
): Promise<{ tree: string; told: string[]; made: boolean } | { error: string }> {
  const cwd = join(workspaceRoot(), `t${threadId}`);
  await mkdir(cwd, { recursive: true });
  const name = basename(folder);
  const tree = join(cwd, name);
  const branch = branchName(threadId, slug);
  let from: string | null = null;
  let made = !existsSync(tree);
  if (made) {
    const theirs = waitedOnBy === null ? null : join(workspaceRoot(), `t${waitedOnBy}`, name);
    const parentBranch =
      theirs && existsSync(theirs) ? await git(theirs, 'rev-parse', '--abbrev-ref', 'HEAD') : null;
    if (parentBranch && parentBranch !== 'HEAD') from = parentBranch;
    // One at a time for each repo: fetching the clone and adding a worktree
    // both write the clone's config, and git refuses the second writer
    // ("could not lock config file", seen 2026-12-19 when six threads on one
    // repo were started together and one was left without a worktree).
    const failed = await inTurn(folder, async () => {
      // Another start for the same thread may have made it while this one
      // waited its turn: two pieces of one thread's work started together
      // share the one worktree (seen 2026-12-29: the second failed with "a
      // branch named ... already exists").
      if (existsSync(tree)) {
        made = false;
        return null;
      }
      const own = await ownClone(folder);
      if ('error' in own) return own;
      const base = from ?? (await baseOf(own.path));
      try {
        await run('git', ['-C', own.path, 'worktree', 'add', '-b', branch, tree, base]);
        return null;
      } catch (error) {
        const detail = error as { stderr?: string; message?: string };
        return { error: (detail.stderr || detail.message || String(error)).trim() };
      }
    });
    if (failed) return failed;
  }
  const on = (await git(tree, 'rev-parse', '--abbrev-ref', 'HEAD')) ?? branch;
  return {
    tree,
    made,
    told: [
      `The repo ${name} is in ${tree}, a git worktree made for this thread, on the branch ${on}. Work in it: Mycroft manages this thread's worktrees, so do not make another one (EnterWorktree is turned off, and do not use git worktree add). Read its CLAUDE.md first if there is one, and follow it for work in that repo.`,
      `It is a worktree of Mycroft's own clone of the repo, fetched from its remote just now. The operator's own checkout is at ${folder}: do not change anything there, and do not expect work that was never pushed to be here.`,
      'The worktree is a fresh checkout: dependencies are not installed, and files git does not track (such as .env) are not here. Set up what the work needs, and say so plainly if something you need is missing.',
      ...(from
        ? [
            `That branch starts from ${from}, the branch of the thread this work split out of, as it was committed. Work not yet committed there is not here.`,
          ]
        : []),
      'Commit your work on that branch, then report it with report_result. Do not push, merge or open a pull request yourself: when you report a result, Mycroft pushes the branch, opens the pull request, waits for CI and has the work reviewed by another model, and sends you anything that needs fixing. The work is delivered only when all of that has passed.',
    ],
  };
}

/** A thread's folder, whether or not it has been made yet. */
export const threadFolder = (threadId: number) => join(workspaceRoot(), `t${threadId}`);

/** The repo worktrees in a thread's folder, by their paths; none when the folder is not there. */
export async function repoTrees(threadId: number): Promise<string[]> {
  const folder = threadFolder(threadId);
  const names = await readdir(folder).catch(() => [] as string[]);
  return names.map((name) => join(folder, name)).filter((tree) => existsSync(join(tree, '.git')));
}

/** Whether a folder is the top of a git repo. */
export const isRepo = async (folder: string) =>
  (await git(folder, 'rev-parse', '--show-toplevel')) === folder;

/** Claude Code's refusal to start in a folder it has not been told to trust. */
export const isUntrusted = (out: string) => /Workspace not trusted/i.test(out);

/** What to do about a start refused for trust; trust is kept per login folder, so each account's is named. */
export const trustAdvice = (loginFolders: string[] = []) =>
  `Claude Code on this machine has not been told to trust Mycroft's workspace folder. Run \`claude\` once in ${workspaceRoot()} and accept the trust prompt; that covers every thread from then on.${
    loginFolders.length > 0
      ? ` Trust is kept per account, so do the same for each account's login folder: ${loginFolders.map((f) => `\`CLAUDE_CONFIG_DIR=${f} claude\``).join(', ')}.`
      : ''
  } Then say /go.`;
