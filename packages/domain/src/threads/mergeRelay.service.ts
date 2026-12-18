import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { promisify } from 'node:util';
import { createSystemActor, type Actor } from '@hodor/core';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadWorktree as WorktreeRow } from '@app/shared/threadWorktree/threadWorktree.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import {
  clashText,
  hasLanded,
  newClashes,
  parseMergeTree,
  readClashes,
  type Clashes,
} from './landing.js';
import { tellThread } from './tell.js';
import { baseOf, git, ownClone } from './workspace.js';

// Carrying news of merges between threads.
//
// Each repo a thread works in is a worktree on the thread's own branch, and a
// record is kept of it. This looks at those branches in Mycroft's own clone of
// the repo and works out, from git alone, three things:
//
//   - a thread's work has landed on the repo's default branch. The thread is
//     told, every other thread working in that repo is told how it now stands
//     (behind, and whether it would conflict), and the operator's own checkout
//     is brought up to date when the project allows it;
//   - the default branch moved some other way and a thread's branch would now
//     conflict with it;
//   - two threads' branches, neither landed, would conflict with each other.
//
// Nothing is merged or resolved here. A session that is awake is told at once;
// one that is asleep is not woken for news, and is given it with its next
// prompt. Every piece of news is also a line in the thread's history.

const run = promisify(execFile);

// PLACEHOLDER, not measured: how long one git command may take.
const GIT_TIMEOUT_MS = 60_000;

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

const short = (sha: string) => sha.slice(0, 8);
const listed = (files: string[]) => files.join(', ');

/** A git command whose failure matters: git's own words come back with it. */
async function tryGit(repo: string, ...args: string[]): Promise<{ ok: boolean; out: string }> {
  try {
    const { stdout } = await run('git', ['-C', repo, ...args], {
      timeout: GIT_TIMEOUT_MS,
      // Never stop to ask for a password or a host key.
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' },
    });
    return { ok: true, out: stdout.trim() };
  } catch (error) {
    const detail = error as { stderr?: string; message?: string };
    return { ok: false, out: (detail.stderr || detail.message || String(error)).trim() };
  }
}

/** What merging `theirs` into `ours` would make, without touching any working tree. */
async function mergeCheck(clone: string, ours: string, theirs: string) {
  try {
    const { stdout } = await run(
      'git',
      ['-C', clone, 'merge-tree', '--write-tree', '--name-only', '--no-messages', ours, theirs],
      { timeout: GIT_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
    );
    return parseMergeTree(stdout);
  } catch (error) {
    // Exit 1 is a merge with conflicts, and still prints the tree and files.
    const detail = error as { code?: number; stdout?: string };
    return detail.code === 1 && detail.stdout
      ? parseMergeTree(detail.stdout)
      : { tree: null, files: [] };
  }
}

/**
 * Bring the operator's own checkout up to the remote's default branch, by
 * fast-forward only. On that branch its files move with it, and git refuses
 * when their uncommitted changes are in the way. On another branch only the
 * local default branch is moved and the working files are left alone. Null
 * when there was nothing to do.
 */
export async function fastForward(
  folder: string,
  branch: string,
): Promise<{ ok: boolean; text: string } | null> {
  if (!existsSync(folder)) return null;
  const name = basename(folder);
  const before = await git(folder, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`);
  // A checkout with no local copy of the branch is not given one.
  if (before === null) return null;
  const fetched = await tryGit(folder, 'fetch', '--quiet', 'origin');
  const failed = (why: string) => ({
    ok: false,
    text: `Could not bring your checkout of ${name} up to date: ${why}. It is as you left it.`,
  });
  if (!fetched.ok) return failed(fetched.out);
  const target = await git(folder, 'rev-parse', '--verify', '--quiet', `origin/${branch}`);
  if (target === null || target === before) return null;
  const current = await git(folder, 'symbolic-ref', '--short', '-q', 'HEAD');
  if (current === branch) {
    const merged = await tryGit(folder, 'merge', '--ff-only', '--quiet', `origin/${branch}`);
    return merged.ok
      ? {
          ok: true,
          text: `Brought your checkout of ${name} up to date: ${branch} ${short(before)} → ${short(target)}.`,
        }
      : failed(merged.out);
  }
  const moved = await tryGit(folder, 'fetch', '--quiet', '.', `origin/${branch}:${branch}`);
  return moved.ok
    ? {
        ok: true,
        text: `Your checkout of ${name} is on ${current ?? 'no branch'}, so only its ${branch} was moved up, ${short(before)} → ${short(target)}. Your working files were left alone.`,
      }
    : failed(moved.out);
}

/** Give a thread a piece of news: a line in its history, and its session told or left a note. */
async function relay(thread: ThreadRow, row: WorktreeRow, text: string, actor: Actor) {
  void noteOwn({ kind: 'relay_merge', thread_id: thread.id, summary: text });
  if (thread.closedAt === null) {
    const sessions = await agentSessionService.findForThreads([thread.id]);
    const awake = sessions.some((s) => s.state !== 'ended' && !s.asleep);
    if (awake) await tellThread(thread.id, `Mycroft: ${text}`, actor).catch(() => false);
    else {
      const now = await threadWorktreeService.findById(row.id);
      await threadWorktreeService.update(
        row.id,
        { untold: [now?.untold, text].filter(Boolean).join('\n') },
        actor,
      );
    }
  }
  await threadService.announce(thread.id);
}

interface Seen {
  row: WorktreeRow;
  thread: ThreadRow;
  head: string;
  ahead: number;
  /** A merge of the branch into the default branch. */
  merged: { tree: string | null; files: string[] };
}

export interface RelayResult {
  landed: number;
  told: number;
}

async function checkFolder(folderId: number, rows: WorktreeRow[], actor: Actor) {
  const result: RelayResult = { landed: 0, told: 0 };
  const folder = await projectFolderService.findById(folderId);
  if (!folder || !existsSync(folder.path)) return result;
  const own = await ownClone(folder.path);
  if ('error' in own) return result;
  const clone = own.path;
  const mainRef = await baseOf(clone);
  const mainSha = await git(clone, 'rev-parse', '--verify', '--quiet', mainRef);
  if (mainRef === 'HEAD' || mainSha === null) return result;
  const mainTree = await git(clone, 'rev-parse', `${mainRef}^{tree}`);
  const main = mainRef.replace(/^origin\//, '');
  const name = basename(folder.path);

  const seen: Seen[] = [];
  for (const row of rows) {
    const thread = await threadService.findById(row.thread_id);
    const head = await git(clone, 'rev-parse', '--verify', '--quiet', `refs/heads/${row.branch}`);
    if (!thread || head === null) continue;
    const ahead = Number(await git(clone, 'rev-list', '--count', `${mainRef}..${row.branch}`));
    const merged =
      ahead > 0 ? await mergeCheck(clone, mainRef, row.branch) : { tree: mainTree, files: [] };
    seen.push({ row, thread, head, ahead, merged });
  }

  const landed = seen.filter((s) =>
    hasLanded({
      base: s.row.baseSha,
      head: s.head,
      ahead: s.ahead,
      mergedTree: s.merged.tree,
      mainTree,
    }),
  );
  const working = seen.filter((s) => !landed.includes(s) && s.thread.closedAt === null);

  for (const s of landed) {
    await threadWorktreeService.update(
      s.row.id,
      {
        headSha: s.head,
        mainSha,
        landedAt: new Date(),
        landedSha: mainSha,
        conflicts: null,
        clashes: null,
      },
      actor,
    );
    await relay(
      s.thread,
      s.row,
      `This thread's work in ${name} (branch ${s.row.branch}) is now on ${main}, at ${short(mainSha)}.`,
      actor,
    );
    result.landed += 1;
  }

  const first = landed[0];
  if (first) {
    const project = await projectService.findById(folder.project_id);
    if (project?.keepsCheckoutCurrent) {
      const moved = await fastForward(folder.path, main);
      if (moved) {
        void noteOwn({
          kind: 'update_checkout',
          thread_id: first.thread.id,
          summary: moved.text,
          failed: !moved.ok,
        });
        await threadService.announce(first.thread.id);
      }
    }
  }

  // Which of the threads still at work would conflict with each other.
  const clashes = new Map<number, Clashes>(working.map((s) => [s.row.id, new Map()]));
  const committed = working.filter((s) => s.ahead > 0);
  for (const [i, a] of committed.entries())
    for (const b of committed.slice(i + 1)) {
      if (a.thread.id === b.thread.id) continue;
      const { files } = await mergeCheck(clone, a.row.branch, b.row.branch);
      if (files.length === 0) continue;
      clashes.get(a.row.id)?.set(b.thread.id, files);
      clashes.get(b.row.id)?.set(a.thread.id, files);
    }

  const titles = new Map(seen.map((s) => [s.thread.id, s.thread.title]));
  const landedTitles = landed.map((s) => `"${s.thread.title}"`).join(' and ');
  for (const s of working) {
    const news: string[] = [];
    const files = s.merged.files;
    const conflicts = files.length === 0 ? null : files.join('\n');
    const behind = Number(await git(clone, 'rev-list', '--count', `${s.row.branch}..${mainRef}`));
    if (landed.length > 0 && behind > 0)
      news.push(
        `The work of ${landedTitles} landed on ${main} in ${name}. Your branch ${s.row.branch} is ${behind} commit${behind === 1 ? '' : 's'} behind ${main} and ${
          files.length === 0
            ? `merges with it cleanly. Bring it up to date (git merge ${mainRef}) before you report your result.`
            : `would conflict with it in: ${listed(files)}. Merge ${mainRef} into your branch and resolve those before you report your result.`
        }`,
      );
    else if (conflicts !== null && conflicts !== s.row.conflicts)
      news.push(
        `${main} in ${name} has moved, and your branch ${s.row.branch} would now conflict with it in: ${listed(files)}. Merge ${mainRef} into your branch and resolve those before you report your result.`,
      );
    const mine = clashes.get(s.row.id) ?? new Map();
    for (const [other, clashing] of newClashes(readClashes(s.row.clashes), mine))
      news.push(
        `Your work in ${name} and the thread "${titles.get(other) ?? other}" both change: ${listed(clashing)}. Neither has landed. Whichever lands second will have to merge the other's changes in; keep out of those files if your part can.`,
      );
    await threadWorktreeService.update(
      s.row.id,
      { headSha: s.head, mainSha, conflicts, clashes: clashText(mine) },
      actor,
    );
    for (const text of news) {
      await relay(s.thread, s.row, text, actor);
      result.told += 1;
    }
  }
  return result;
}

let running: Promise<RelayResult> | null = null;
let again = false;

export const mergeRelayService = {
  /** Keep a record of a repo a thread has a worktree of; the first call for it is the one that counts. */
  async note(threadId: number, folderId: number, tree: string, made: boolean): Promise<void> {
    if (await threadWorktreeService.findInFolder(threadId, folderId)) return;
    const head = await git(tree, 'rev-parse', 'HEAD');
    const branch = await git(tree, 'rev-parse', '--abbrev-ref', 'HEAD');
    if (head === null || branch === null) return;
    // A worktree made before records were kept: where its branch left the default branch.
    const base = made
      ? head
      : ((await git(tree, 'merge-base', await baseOf(tree), 'HEAD')) ?? head);
    await threadWorktreeService.create(
      {
        thread_id: threadId,
        folder_id: folderId,
        name: basename(tree),
        tree,
        branch,
        baseSha: base,
        headSha: head,
        mainSha: null,
        conflicts: null,
        clashes: null,
        landedAt: null,
        landedSha: null,
        untold: null,
      },
      await systemActor(),
    );
  },

  /** News a thread's sleeping session was not given, taken so it can go with the next prompt. */
  async takeUntold(threadId: number): Promise<string | null> {
    const rows = (await threadWorktreeService.findForThread(threadId)).filter((r) => r.untold);
    if (rows.length === 0) return null;
    const actor = await systemActor();
    for (const row of rows) await threadWorktreeService.update(row.id, { untold: null }, actor);
    return rows.map((r) => r.untold).join('\n');
  },

  /**
   * Look at every branch that has not landed, once. A call made while a look
   * is under way waits for it and then looks again, so nothing is missed and
   * no two looks run together.
   */
  check(): Promise<RelayResult> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      const total: RelayResult = { landed: 0, told: 0 };
      do {
        again = false;
        const actor = await systemActor();
        const byFolder = new Map<number, WorktreeRow[]>();
        for (const row of await threadWorktreeService.findUnlanded())
          byFolder.set(row.folder_id, [...(byFolder.get(row.folder_id) ?? []), row]);
        for (const [folderId, rows] of byFolder) {
          const found = await checkFolder(folderId, rows, actor).catch(() => null);
          if (found) {
            total.landed += found.landed;
            total.told += found.told;
          }
        }
      } while (again);
      return total;
    })().finally(() => {
      running = null;
    });
    return running;
  },
};
