import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { promisify } from 'node:util';
import { createSystemActor, type Actor } from '@hodor/core';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadWorktree as WorktreeRow } from '@app/shared/threadWorktree/threadWorktree.schemas.js';
import type { MergeConflict as ConflictRow } from '@app/shared/mergeConflict/mergeConflict.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { deliveryService } from '../delivery/delivery.service.js';
import { mergeConflictService } from '../mergeConflict/mergeConflict.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import {
  allFiles,
  conflictLine,
  ending,
  POLICY,
  readFiles,
  type Ending,
  wakesForConflict,
  WOKE_FOR,
} from './conflicts.js';
import { isMerged } from './doneGate.js';
import {
  clashText,
  hasLanded,
  newClashes,
  parseMergeTree,
  readClashes,
  workedOnSinceLanding,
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
//
// Every conflict found is also kept as a record of its own, which outlives it:
// which thread, which repo, which files, against what, and how it ended. One
// thread's branch against the default branch is one record. Two unlanded
// threads that change the same files share one record, held under the thread
// with the lower id; when either lands it is closed as superseded and the
// other thread's conflict with the default branch carries on from it. What was
// kept and why is added to the record by the session that resolved it (see
// conflicts.service.ts); a session that has not said is asked.

const run = promisify(execFile);

// PLACEHOLDER, not measured: how long one git command may take.
const GIT_TIMEOUT_MS = 60_000;

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** A thread's branch whose tip moved since it was last looked at, and the files it changes. */
export interface BranchMoved {
  thread_id: number;
  /** The project whose folder the branch is of: the repo's own project. */
  project_id: number;
  files: string[];
}
type BranchHandler = (moved: BranchMoved, actor: Actor) => Promise<void>;
const branchHandlers: BranchHandler[] = [];
/** Be told of each branch that gets new commits (project areas listen; registered here to keep imports one way). */
export function onBranchMoved(handler: BranchHandler): void {
  branchHandlers.push(handler);
}

/** A thread's branch that is now on its repo's default branch, by anyone's merge. */
type LandedHandler = (thread: ThreadRow, row: WorktreeRow, actor: Actor) => Promise<void>;
const landedHandlers: LandedHandler[] = [];
/** Be told when a thread's branch lands (the done gate listens, to finish the thread's delivery). */
export function onLanded(handler: LandedHandler): void {
  landedHandlers.push(handler);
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

/** Whether `commit` is in the history of `tip`. */
async function contains(clone: string, tip: string, commit: string | null): Promise<boolean> {
  if (commit === null) return false;
  return (await tryGit(clone, 'merge-base', '--is-ancestor', commit, tip)).ok;
}

/**
 * The commit on a branch that first took the other side in: the earliest one
 * on the branch's own line, since the conflict was first seen, that has the
 * other side in its history. The branch's tip when its line was rewritten.
 */
async function tookIn(clone: string, since: string, tip: string, theirs: string): Promise<string> {
  const line = await git(clone, 'rev-list', '--first-parent', '--reverse', `${since}..${tip}`);
  for (const commit of (line ?? '').split('\n').filter(Boolean))
    if (await contains(clone, commit, theirs)) return commit;
  return tip;
}

// What a session woken for a conflict is told besides the conflict itself.
const DO_NOW =
  ' Your pull request is open and cannot be merged or checked until this is done, so do it now: commit, and report_result again. Do not push: Mycroft pushes and checks again.';

/**
 * Give a thread a piece of news: a line in its history, and its session told
 * or left a note. With `wake`, an idle or sleeping session is woken for it
 * (the news is that its open pull request conflicts with the default branch,
 * which nothing else will put right); true when it was.
 */
async function relay(
  thread: ThreadRow,
  row: WorktreeRow,
  text: string,
  actor: Actor,
  wake = false,
): Promise<boolean> {
  void noteOwn({ kind: 'relay_merge', thread_id: thread.id, summary: text });
  if (wake && thread.closedAt === null && !thread.core) {
    const woken = await tellThread(thread.id, `Mycroft: ${text}`, actor, {
      kind: 'result',
      asked: true,
    }).catch(() => false);
    if (woken) {
      await threadService.announce(thread.id);
      return true;
    }
  }
  // A thread Mycroft's core speaks for has no session to tell or to keep news
  // for: each piece of its work is a fresh worker, and a branch that will not
  // merge is put right by a piece of work when it is released.
  if (thread.closedAt === null && !thread.core) {
    const sessions = await agentSessionService.findForThreads([thread.id]);
    const awake = sessions.some((s) => s.state !== 'ended' && !s.asleep);
    if (awake)
      await tellThread(thread.id, `Mycroft: ${text}`, actor, {
        kind: 'notice',
        topic: 'merge',
      }).catch(() => false);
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
  return false;
}

/**
 * Whether a thread's session is to be woken for a conflict with the default
 * branch: the thread has a session of its own (not the core's), its work in
 * this repo has a pull request that is open and not merged, and it has not
 * been woken for this conflict before. A pull request that conflicts runs no
 * checks and cannot be merged, so the news cannot wait for "its next turn":
 * with the work handed in there is no next turn (2026-12-29).
 */
async function wakesFor(thread: ThreadRow, row: WorktreeRow, record: ConflictRow | undefined) {
  if (!record) return false;
  const d = await deliveryService.findForBranch(thread.id, row.branch, row.tree);
  return wakesForConflict({
    core: thread.core,
    closed: thread.closedAt !== null,
    note: record.note,
    pullRequest: d !== undefined && d.prNumber !== null && !isMerged(d),
  });
}

interface Seen {
  row: WorktreeRow;
  thread: ThreadRow;
  head: string;
  ahead: number;
  behind: number;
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
    const behind = Number(await git(clone, 'rev-list', '--count', `${row.branch}..${mainRef}`));
    seen.push({ row, thread, head, ahead, behind, merged });
    if (ahead > 0 && head !== row.headSha && branchHandlers.length > 0) {
      const files = ((await git(clone, 'diff', '--name-only', `${mainRef}...${row.branch}`)) ?? '')
        .split('\n')
        .filter(Boolean);
      const moved = { thread_id: thread.id, project_id: folder.project_id, files };
      for (const handler of branchHandlers) await handler(moved, actor).catch(() => undefined);
    }
  }

  const landed = seen.filter((s) =>
    hasLanded({
      base: s.row.baseSha,
      head: s.head,
      ahead: s.ahead,
      behind: s.behind,
      mergedTree: s.merged.tree,
      mainTree,
    }),
  );
  const working = seen.filter((s) => !landed.includes(s) && s.thread.closedAt === null);

  // The conflicts of this repo that are on record as open, and the ones this
  // look has ended.
  const open = await mergeConflictService.findOpenInFolder(folderId);
  const ended = new Set<number>();
  /**
   * The threads whose landed work a branch now conflicts with: those whose
   * branches changed one of the files in conflict and are not yet in the
   * branch's own history. Worked out from git, so it holds whether or not the
   * two were ever seen to clash before one landed.
   */
  const causesOf = async (s: Seen, files: string[]): Promise<ThreadRow[]> => {
    const found: ThreadRow[] = [];
    const now = new Set(landed.map((l) => l.row.id));
    const earlier = (await threadWorktreeService.findLandedInFolder(folderId)).filter(
      (row) => !now.has(row.id),
    );
    for (const row of [...landed.map((l) => ({ ...l.row, headSha: l.head })), ...earlier]) {
      if (row.thread_id === s.thread.id || row.headSha === null) continue;
      if (found.some((t) => t.id === row.thread_id)) continue;
      if (await contains(clone, s.head, row.headSha)) continue;
      const changed = await git(clone, 'diff', '--name-only', row.baseSha, row.headSha);
      if (!(changed ?? '').split('\n').some((file) => files.includes(file))) continue;
      const thread =
        landed.find((l) => l.row.id === row.id)?.thread ??
        (await threadService.findById(row.thread_id));
      if (thread) found.push(thread);
    }
    return found;
  };
  const repoOf = (record: ConflictRow, other: string) =>
    conflictLine({
      id: record.id,
      repo: name,
      against: record.against,
      other,
      files: readFiles(record.files),
    });
  /** Close a conflict's record and say so in its thread; a session that settled it without saying how is asked. */
  const end = async (
    record: ConflictRow,
    thread: ThreadRow,
    how: Ending,
    resolutionSha: string | null,
    row?: WorktreeRow,
  ) => {
    ended.add(record.id);
    await mergeConflictService.update(
      record.id,
      { state: how.state, note: how.note, resolvedAt: new Date(), resolutionSha },
      actor,
    );
    const other =
      record.against === 'main'
        ? main
        : (titlesAll.get(
            record.thread_id === thread.id ? (record.otherThread_id ?? 0) : record.thread_id,
          ) ?? 'another thread');
    const line = `${repoOf(record, other)} is ${how.state === 'resolved' ? 'resolved' : 'gone'}. ${how.note}`;
    if (how.state === 'resolved' && record.kept === null && row && thread.closedAt === null) {
      await relay(
        thread,
        row,
        `${line} Say what you kept from each side and why with conflict_resolved (conflict ${record.id}).`,
        actor,
      );
      result.told += 1;
      return;
    }
    void noteOwn({ kind: 'conflict', thread_id: thread.id, summary: line });
    await threadService.announce(thread.id);
  };
  const titlesAll = new Map(seen.map((s) => [s.thread.id, s.thread.title]));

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
    for (const told of landedHandlers) await told(s.thread, s.row, actor).catch(() => undefined);
    for (const record of open) {
      if (ended.has(record.id)) continue;
      if (record.against === 'main' && record.worktree_id === s.row.id) {
        // A branch that took the default branch in and ended up the same as
        // it also reads as landed; the commit that settled it is the merge.
        const merged = await contains(clone, s.head, record.theirsSha);
        await end(
          record,
          s.thread,
          ending({ landed: !merged, closed: false, merged }),
          merged && record.theirsSha
            ? await tookIn(clone, record.oursSha, s.head, record.theirsSha)
            : mainSha,
          s.row,
        );
      } else if (
        record.against === 'thread' &&
        (record.thread_id === s.thread.id || record.otherThread_id === s.thread.id)
      ) {
        ended.add(record.id);
        await mergeConflictService.update(
          record.id,
          {
            state: 'superseded',
            resolvedAt: new Date(),
            note: `"${s.thread.title}" landed first. The other thread's conflict with ${main} carries on from this one.`,
          },
          actor,
        );
      }
    }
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
  // `<lower thread id>:<higher thread id>` → the record of that pair's conflict.
  const pairs = new Map<string, number>();
  const committed = working.filter((s) => s.ahead > 0);
  for (const [i, a] of committed.entries())
    for (const b of committed.slice(i + 1)) {
      if (a.thread.id === b.thread.id) continue;
      const { files } = await mergeCheck(clone, a.row.branch, b.row.branch);
      if (files.length === 0) continue;
      clashes.get(a.row.id)?.set(b.thread.id, files);
      clashes.get(b.row.id)?.set(a.thread.id, files);
      // One record for the pair, held under the thread with the lower id.
      const [lo, hi] = a.thread.id < b.thread.id ? [a, b] : [b, a];
      const known = open.find(
        (r) =>
          r.against === 'thread' &&
          !ended.has(r.id) &&
          r.thread_id === lo.thread.id &&
          r.otherThread_id === hi.thread.id,
      );
      if (!known) {
        const made = await mergeConflictService.create(
          {
            thread_id: lo.thread.id,
            folder_id: folderId,
            worktree_id: lo.row.id,
            against: 'thread',
            otherThread_id: hi.thread.id,
            branch: lo.row.branch,
            files: files.join('\n'),
            oursSha: lo.head,
            theirsSha: hi.head,
            state: 'open',
            note: null,
            resolvedAt: null,
            resolutionSha: null,
            kept: null,
            whatKept: null,
            reasoning: null,
            reportedBy_id: null,
            asked: null,
            askedAt: null,
            ruling: null,
            rulingReason: null,
            ruledBy: null,
            decision_id: null,
          },
          actor,
        );
        pairs.set(`${lo.thread.id}:${hi.thread.id}`, made.id);
      } else {
        pairs.set(`${lo.thread.id}:${hi.thread.id}`, known.id);
        const all = allFiles(readFiles(known.files), files);
        if (all.length !== readFiles(known.files).length)
          await mergeConflictService.update(known.id, { files: all.join('\n') }, actor);
      }
    }
  // A pair on record that no longer conflicts, with neither side landed: one
  // took the other in, or a change was withdrawn, or a thread was closed.
  for (const record of open) {
    if (record.against !== 'thread' || ended.has(record.id) || record.otherThread_id === null)
      continue;
    if (pairs.has(`${record.thread_id}:${record.otherThread_id}`)) continue;
    const lo = seen.find((s) => s.row.id === record.worktree_id);
    const hi = seen.find((s) => s.thread.id === record.otherThread_id);
    const loTook = lo && hi ? await contains(clone, lo.head, record.theirsSha) : false;
    const hiTook = !loTook && lo && hi ? await contains(clone, hi.head, record.oursSha) : false;
    const taker = loTook ? lo : hiTook ? hi : undefined;
    const how = ending({
      landed: false,
      closed: !lo || !hi || lo.thread.closedAt !== null || hi.thread.closedAt !== null,
      merged: taker !== undefined,
    });
    const sha =
      loTook && lo && record.theirsSha
        ? await tookIn(clone, record.oursSha, lo.head, record.theirsSha)
        : hiTook && hi && record.theirsSha
          ? await tookIn(clone, record.theirsSha, hi.head, record.oursSha)
          : null;
    const told = taker ?? lo ?? hi;
    if (told) await end(record, told.thread, how, sha, taker?.row);
    else {
      ended.add(record.id);
      await mergeConflictService.update(
        record.id,
        { state: how.state, note: how.note, resolvedAt: new Date() },
        actor,
      );
    }
  }
  // A conflict with the default branch on record for a branch that is no
  // longer at work here: its thread was closed, or the branch is gone.
  for (const record of open) {
    if (record.against !== 'main' || ended.has(record.id)) continue;
    if (working.some((s) => s.row.id === record.worktree_id)) continue;
    const s = seen.find((x) => x.row.id === record.worktree_id);
    const how = ending({ landed: false, closed: true, merged: false });
    if (s) await end(record, s.thread, how, null);
    else {
      ended.add(record.id);
      await mergeConflictService.update(
        record.id,
        { state: how.state, note: how.note, resolvedAt: new Date() },
        actor,
      );
    }
  }

  const titles = new Map(seen.map((s) => [s.thread.id, s.thread.title]));
  const landedTitles = landed.map((s) => `"${s.thread.title}"`).join(' and ');
  for (const s of working) {
    const news: string[] = [];
    const files = s.merged.files;
    const conflicts = files.length === 0 ? null : files.join('\n');
    const behind = Number(await git(clone, 'rev-list', '--count', `${s.row.branch}..${mainRef}`));

    // The record of this branch's conflict with the default branch.
    let record = open.find(
      (r) => r.against === 'main' && r.worktree_id === s.row.id && !ended.has(r.id),
    );
    const fresh = files.length > 0 && !record;
    if (files.length > 0 && !record) {
      const cause = await causesOf(s, files);
      record = await mergeConflictService.create(
        {
          thread_id: s.thread.id,
          folder_id: folderId,
          worktree_id: s.row.id,
          against: 'main',
          // The thread whose landing brought the conflict about, when one did.
          otherThread_id: cause[0]?.id ?? null,
          branch: s.row.branch,
          files: files.join('\n'),
          oursSha: s.head,
          theirsSha: mainSha,
          state: 'open',
          note:
            cause.length === 0
              ? null
              : `Follows the landing of ${cause.map((c) => `"${c.title}"`).join(' and ')}.`,
          resolvedAt: null,
          resolutionSha: null,
          kept: null,
          whatKept: null,
          reasoning: null,
          reportedBy_id: null,
          asked: null,
          askedAt: null,
          ruling: null,
          rulingReason: null,
          ruledBy: null,
          decision_id: null,
        },
        actor,
      );
    } else if (files.length > 0 && record) {
      const all = allFiles(readFiles(record.files), files);
      if (all.length !== readFiles(record.files).length)
        await mergeConflictService.update(record.id, { files: all.join('\n') }, actor);
    } else if (record) {
      // It conflicted and no longer does: the branch took the default branch
      // in as it stood then, or a change was withdrawn.
      const merged = await contains(clone, s.head, record.theirsSha);
      await end(
        record,
        s.thread,
        ending({ landed: false, closed: false, merged }),
        merged && record.theirsSha
          ? await tookIn(clone, record.oursSha, s.head, record.theirsSha)
          : null,
        s.row,
      );
    }
    const numbered = record && files.length > 0 ? ` (conflict #${record.id})` : '';
    // Its pull request is open and now conflicts: its session is woken, once.
    const wake = files.length > 0 && (await wakesFor(s.thread, s.row, record));
    let conflictNews: string | null = null;

    if (landed.length > 0 && behind > 0) {
      news.push(
        `The work of ${landedTitles} landed on ${main} in ${name}. Your branch ${s.row.branch} is ${behind} commit${behind === 1 ? '' : 's'} behind ${main} and ${
          files.length === 0
            ? `merges with it cleanly. Bring it up to date (git merge ${mainRef}) before you report your result.`
            : `would conflict with it in: ${listed(files)}${numbered}. Merge ${mainRef} into your branch and resolve those before you report your result. ${POLICY}`
        }`,
      );
      if (files.length > 0) conflictNews = news.at(-1) ?? null;
    } else if (conflicts !== null && (conflicts !== s.row.conflicts || fresh)) {
      news.push(
        `${main} in ${name} has moved, and your branch ${s.row.branch} would now conflict with it in: ${listed(files)}${numbered}. Merge ${mainRef} into your branch and resolve those before you report your result. ${POLICY}`,
      );
      conflictNews = news.at(-1) ?? null;
    } else if (wake) {
      // The conflict was told of before its pull request was opened: with the
      // pull request open it is said again, to a session that is woken for it.
      news.push(
        `Your branch ${s.row.branch} in ${name} conflicts with ${main} in: ${listed(files)}${numbered}. Merge ${mainRef} into your branch and resolve those. ${POLICY}`,
      );
      conflictNews = news.at(-1) ?? null;
    }
    const mine = clashes.get(s.row.id) ?? new Map();
    for (const [other, clashing] of newClashes(readClashes(s.row.clashes), mine)) {
      const pair = pairs.get(`${Math.min(s.thread.id, other)}:${Math.max(s.thread.id, other)}`);
      news.push(
        `Your work in ${name} and the thread "${titles.get(other) ?? other}" both change: ${listed(clashing)}${pair ? ` (conflict #${pair})` : ''}. Neither has landed. Whichever lands second will have to merge the other's changes in; keep out of those files if your part can.`,
      );
    }
    await threadWorktreeService.update(
      s.row.id,
      { headSha: s.head, mainSha, conflicts, clashes: clashText(mine) },
      actor,
    );
    for (const text of news) {
      // Only the conflict with the default branch wakes; "both threads change
      // the same files" is left for the session's next turn as before.
      const waking = wake && text === conflictNews;
      const woken = await relay(s.thread, s.row, waking ? `${text}${DO_NOW}` : text, actor, waking);
      // Put on the conflict's record whether or not a session was there to
      // wake, so the same conflict is never the reason for a second try.
      if (waking && record)
        await mergeConflictService.update(
          record.id,
          {
            note: [
              record.note,
              `${WOKE_FOR} ${woken ? 'its session was woken for it.' : 'it had no session to wake.'}`,
            ]
              .filter(Boolean)
              .join(' '),
          },
          actor,
        );
      result.told += 1;
    }
  }
  return result;
}

/**
 * Landed branches that hold new work are put back among the ones looked at:
 * the landing is forgotten and the branch starts from where it landed, so the
 * later commits count as its work and go through the done gate.
 */
async function reopenWorkedOn(actor: Actor): Promise<number> {
  let reopened = 0;
  for (const row of await threadWorktreeService.findLanded()) {
    if (row.landedSha === null || !existsSync(row.tree)) continue;
    const head = await git(
      row.tree,
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/heads/${row.branch}`,
    );
    if (head === null || head === row.headSha) continue;
    const newCommits =
      Number(await git(row.tree, 'rev-list', '--count', `${row.landedSha}..${head}`)) || 0;
    if (newCommits === 0) continue;
    const changedFiles = (
      (await git(row.tree, 'diff', '--name-only', `${await baseOf(row.tree)}...${head}`)) ?? ''
    )
      .split('\n')
      .filter(Boolean).length;
    if (!workedOnSinceLanding({ landedHead: row.headSha, head, newCommits, changedFiles }))
      continue;
    const thread = await threadService.findById(row.thread_id);
    if (!thread || thread.closedAt !== null) continue;
    await threadWorktreeService.update(
      row.id,
      { baseSha: row.landedSha, landedAt: null, landedSha: null },
      actor,
    );
    void noteOwn({
      kind: 'delivery',
      thread_id: thread.id,
      summary: `${row.name} (${row.branch}) has ${newCommits} commit${newCommits === 1 ? '' : 's'} made since it landed: looking at the branch again`,
    });
    reopened += 1;
  }
  return reopened;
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
        await reopenWorkedOn(actor).catch(() => 0);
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
