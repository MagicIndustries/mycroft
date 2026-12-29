import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { promisify } from 'node:util';
import type { Actor } from '@hodor/core';
import { agentSessionRepository } from '../agentSession/agentSession.repository.js';
import { briefAmendmentRepository } from '../briefAmendment/briefAmendment.repository.js';
import { coreTurnRepository } from '../coreTurn/coreTurn.repository.js';
import { threadBriefRepository } from '../threadBrief/threadBrief.repository.js';
import { workItemRepository } from '../workItem/workItem.repository.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { consoleService } from '../console/console.service.js';
import { decisionRepository } from '../decision/decision.repository.js';
import { deliveryRepository } from '../delivery/delivery.repository.js';
import { mergeConflictRepository } from '../mergeConflict/mergeConflict.repository.js';
import { noticeRepository } from '../notice/notice.repository.js';
import { operatorQuestionRepository } from '../operatorQuestion/operatorQuestion.repository.js';
import { orchestratorActionRepository } from '../orchestratorAction/orchestratorAction.repository.js';
import { planRepository } from '../plan/plan.repository.js';
import { planService } from '../plan/plan.service.js';
import { planStepRepository } from '../planStep/planStep.repository.js';
import { resultPacketRepository } from '../resultPacket/resultPacket.repository.js';
import { sessionReplacementRepository } from '../sessionReplacement/sessionReplacement.repository.js';
import { termRepository } from '../term/term.repository.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import { threadRepository } from '../thread/thread.repository.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryRepository } from '../threadEntry/threadEntry.repository.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { threadNudgeRepository } from '../threadNudge/threadNudge.repository.js';
import { threadProjectRepository } from '../threadProject/threadProject.repository.js';
import { threadWorktreeRepository } from '../threadWorktree/threadWorktree.repository.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { git, reposRoot, workspaceRoot } from './workspace.js';

// Stopping, clearing and deleting a thread: the operator's ways out (thread
// 233, 2026-12-28: "stop", "/clear", "clear the context" and "delete this
// thread" were each handed to its session as a prompt; the session could do
// none of them, and nine threads under it kept working on opus).

const run = promisify(execFile);

/**
 * Threads stopped, with when. Lines typed before the stop that are still on
 * their way to a session (an intake still laying out its plan, a launch
 * waiting for room) are dropped when they get there; a line typed after it
 * goes on. In memory: a restart loses it, but by then the sessions are ended
 * and the plans held, which is what lasts.
 */
const halted = new Map<number, Date>();

/** The thread and every thread under it, the thread first. */
export async function treeOf(thread: ThreadRow): Promise<ThreadRow[]> {
  const all = [thread];
  for (let i = 0; i < all.length; i++) {
    const at = all[i];
    if (at) all.push(...(await threadService.findChildren(at.id)));
  }
  return all;
}

/** When the thread, or one above it, was stopped; null when neither was. */
export async function stoppedSince(thread: ThreadRow): Promise<Date | null> {
  let at: ThreadRow | undefined = thread;
  for (let hops = 0; at && hops < 50; hops++) {
    const since = halted.get(at.id);
    if (since) return since;
    at = at.parent_id === null ? undefined : await threadService.findById(at.parent_id);
  }
  return null;
}

/** Whether a line written at `written` for this thread was overtaken by a stop. */
export async function overtaken(thread: ThreadRow, written: Date): Promise<boolean> {
  const since = await stoppedSince(thread);
  return since !== null && written.getTime() <= since.getTime();
}

/** The operator spoke to the thread after stopping it: it may run again. */
export function resume(threadId: number): void {
  halted.delete(threadId);
}

/** Whether the thread itself is stopped (not one above it). */
export const isHalted = (threadId: number): boolean => halted.has(threadId);

const live = (s: { state: string; asleep: boolean }) => s.state !== 'ended' || s.asleep;

/**
 * End the threads' sessions now. `resumable` leaves each one able to carry on
 * its own conversation with the next line (a stop); otherwise the next line
 * starts a new session that carries nothing over (a clear, a delete).
 */
export async function endSessions(
  threadIds: number[],
  actor: Actor,
  resumable: boolean,
): Promise<number> {
  let ended = 0;
  for (const s of await agentSessionService.findForThreads(threadIds)) {
    if (!live(s)) continue;
    if (s.state !== 'ended') {
      await consoleService.end(s.id, actor).catch(() => undefined);
      ended++;
    }
    await agentSessionService.update(s.id, { asleep: resumable }, actor);
  }
  return ended;
}

export interface Stopped {
  threads: number;
  sessions: number;
  plans: number;
  dropped: number;
}

/**
 * Stop a thread and everything under it, at once: no plan starts another
 * step, every session ends, and lines still waiting to go on are dropped.
 */
export async function stopTree(thread: ThreadRow, actor: Actor): Promise<Stopped> {
  const tree = await treeOf(thread);
  const now = new Date();
  // First, so nothing in flight starts anything while the rest is done.
  for (const t of tree) halted.set(t.id, now);
  let plans = 0;
  for (const t of tree) {
    const plan = await planService.findOpenForThread(t.id);
    if (plan && plan.status !== 'stopped') {
      await planService.update(plan.id, { status: 'stopped', finishedAt: now }, actor);
      plans++;
    }
  }
  const ids = tree.map((t) => t.id);
  const sessions = await endSessions(ids, actor, true);
  let dropped = 0;
  for (const e of await threadEntryService.findForThreads(ids))
    if (e.doneAt === null && (e.kind === 'prompt' || e.kind === 'later')) {
      await threadEntryService.update(
        e.id,
        {
          doneAt: now,
          outcome: `${e.outcome ? `${e.outcome}\n\n` : ''}Dropped: you stopped the thread.`,
        },
        actor,
      );
      dropped++;
    }
  return { threads: tree.length, sessions, plans, dropped };
}

/** What a stop did, in words. */
export function stoppedText(title: string, s: Stopped): string {
  const parts = [
    s.sessions === 0
      ? 'No session was running.'
      : `Ended ${s.sessions} session${s.sessions === 1 ? '' : 's'}${s.threads > 1 ? ` across ${s.threads} threads` : ''}.`,
    s.plans > 0 ? `Held ${s.plans === 1 ? 'its plan' : `${s.plans} plans`}: no step starts.` : '',
    s.dropped > 0
      ? `Dropped ${s.dropped} line${s.dropped === 1 ? '' : 's'} still waiting to go on.`
      : '',
    'Nothing runs until you type here again: a session picks up its own conversation, or say /clear first to start one afresh.',
  ];
  return [`Stopped "${title}".`, ...parts].filter(Boolean).join(' ');
}

// ---- deleting ----

/** A worktree of one of the threads that holds work its remote does not have. */
export interface Unsaved {
  thread_id: number;
  tree: string;
  branch: string;
  changed: number;
  commits: number;
}

/** Worktrees of these threads with changes or commits that exist nowhere else. */
export async function unsavedWork(threadIds: number[]): Promise<Unsaved[]> {
  const out: Unsaved[] = [];
  for (const id of threadIds)
    for (const w of await threadWorktreeService.findForThread(id)) {
      if (!existsSync(w.tree)) continue;
      const status = (await git(w.tree, 'status', '--porcelain')) ?? '';
      const ahead = (await git(w.tree, 'log', '--oneline', 'HEAD', '--not', '--remotes')) ?? '';
      const changed = status.split('\n').filter(Boolean).length;
      const commits = ahead.split('\n').filter(Boolean).length;
      if (changed > 0 || commits > 0)
        out.push({ thread_id: id, tree: w.tree, branch: w.branch, changed, commits });
    }
  return out;
}

/** What deleting would lose, for the question that asks first. */
export function deleteQuestion(title: string, tree: ThreadRow[], unsaved: Unsaved[]): string {
  return [
    `Delete "${title}"${tree.length > 1 ? ` and the ${tree.length - 1} thread${tree.length === 2 ? '' : 's'} under it` : ''}, with all ${tree.length > 1 ? 'their' : 'its'} history? This cannot be undone.`,
    unsaved.length > 0
      ? [
          'Work that exists nowhere else and would be lost:',
          ...unsaved.map(
            (u) =>
              `- ${u.tree}: ${[u.changed ? `${u.changed} changed file${u.changed === 1 ? '' : 's'}` : '', u.commits ? `${u.commits} unpushed commit${u.commits === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}`,
          ),
        ].join('\n')
      : 'No unpushed work would be lost. Branches already pushed, and pull requests, stay on GitHub.',
  ].join('\n\n');
}

/** Remove a thread's worktrees of Mycroft's own clones, its branches, and its folder. */
async function removeFolders(threadId: number): Promise<void> {
  for (const w of await threadWorktreeService.findForThread(threadId)) {
    if (!existsSync(w.tree)) continue;
    const common = await git(w.tree, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    // Only Mycroft's own clones: a worktree of one of the operator's folders is left.
    if (!common?.startsWith(reposRoot() + sep)) continue;
    await run('git', ['--git-dir', common, 'worktree', 'remove', '--force', w.tree]).catch(
      () => undefined,
    );
    await run('git', ['--git-dir', common, 'branch', '-D', w.branch]).catch(() => undefined);
  }
  const folder = join(workspaceRoot(), `t${threadId}`);
  // Left when a whole clone with work of its own was made inside it.
  if (existsSync(folder) && (await unsavedClones(folder)) === 0)
    await rm(folder, { recursive: true, force: true });
}

async function unsavedClones(folder: string): Promise<number> {
  const { stdout } = await run('find', [
    folder,
    '-mindepth',
    '2',
    '-maxdepth',
    '2',
    '-name',
    '.git',
    '-type',
    'd',
  ]).catch(() => ({ stdout: '' }));
  let held = 0;
  for (const g of stdout.split('\n').filter(Boolean)) {
    const clone = g.slice(0, -'/.git'.length);
    if (!(await git(clone, 'remote'))) continue;
    const dirty = await git(clone, 'status', '--porcelain');
    const ahead = await git(clone, 'log', '--oneline', '--branches', '--not', '--remotes');
    if (dirty || ahead) held++;
  }
  return held;
}

/**
 * Delete a thread, everything under it and their history: stopped first, then
 * every record that names them, through the repositories, then their folders.
 * Session records stay, archived and taken off the threads, as the reset does.
 */
export async function deleteTree(thread: ThreadRow, actor: Actor): Promise<number> {
  const tree = await treeOf(thread);
  await stopTree(thread, actor);
  const ids = tree.map((t) => t.id);
  await endSessions(ids, actor, false);
  for (const id of ids) await removeFolders(id).catch(() => undefined);
  // The core's work items first, newest first: each names the thread its
  // worker worked in, its packet and the item it replaced, all removed below.
  for (const id of ids)
    for (const item of (await workItemRepository.findForThread(id)).reverse())
      await workItemRepository.remove(item.id, actor);
  // Children before parents, so nothing is removed while another row points at it.
  for (const id of [...ids].reverse()) {
    await resultPacketRepository.removeMany({ thread_id: id }, actor);
    await deliveryRepository.removeMany({ thread_id: id }, actor);
    await noticeRepository.removeMany({ thread_id: id }, actor);
    await operatorQuestionRepository.removeMany({ thread_id: id }, actor);
    await sessionReplacementRepository.removeMany({ thread_id: id }, actor);
    await planStepRepository.removeMany({ thread_id: id }, actor);
    for (const plan of await planRepository.findForThread(id))
      await planStepRepository.removeMany({ plan_id: plan.id }, actor);
    await planRepository.removeMany({ thread_id: id }, actor);
    // Mycroft's own record of what it did stays in its own threads, unlinked.
    await orchestratorActionRepository.updateMany({ thread_id: id }, { thread_id: null }, actor);
    await mergeConflictRepository.removeMany({ thread_id: id }, actor);
    await mergeConflictRepository.removeMany({ otherThread_id: id }, actor);
    for (const w of await threadWorktreeService.findForThread(id))
      await mergeConflictRepository.removeMany({ worktree_id: w.id }, actor);
    await threadWorktreeRepository.removeMany({ thread_id: id }, actor);
    await threadProjectRepository.removeMany({ thread_id: id }, actor);
    await decisionRepository.updateMany({ thread_id: id }, { thread_id: null }, actor);
    await termRepository.updateMany({ fromThread_id: id }, { fromThread_id: null }, actor);
    await threadNudgeRepository.removeMany({ thread_id: id }, actor);
    await threadNudgeRepository.removeMany({ child_id: id }, actor);
    // The core's record of the thread (core/core.service.ts): its turns, and
    // its brief and what amended it, before the lines they name.
    await coreTurnRepository.removeMany({ thread_id: id }, actor);
    for (const brief of await threadBriefRepository.findForThread(id).then((b) => (b ? [b] : [])))
      await briefAmendmentRepository.removeMany({ brief_id: brief.id }, actor);
    await threadBriefRepository.removeMany({ thread_id: id }, actor);
    await threadEntryRepository.removeMany({ thread_id: id }, actor);
    await agentSessionRepository.updateMany(
      { thread_id: id },
      { thread_id: null, archived: true },
      actor,
    );
  }
  for (const id of [...ids].reverse()) {
    await threadRepository.update(id, { parent_id: null }, actor);
    await threadRepository.remove(id, actor);
    halted.delete(id);
  }
  return ids.length;
}
