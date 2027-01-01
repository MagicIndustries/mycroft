import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { WorkItem as WorkItemRow } from '@app/shared/workItem/workItem.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { briefAmendmentService } from '../briefAmendment/briefAmendment.service.js';
import { isHeldByLimit } from '../limits/limits.js';
import { limitsService } from '../limits/limits.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { projectLinksService } from '../projectLinks/projectLinks.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService as threads } from '../thread/thread.service.js';
import { threadBriefService } from '../threadBrief/threadBrief.service.js';
import { packetText } from '../threads/packets.js';
import { git, isRepo, repoTrees, threadFolder, workspaceRoot } from '../threads/workspace.js';
import { workItemService } from '../workItem/workItem.service.js';
import { readOrder, touchedRepos, type WorkOrder } from './order.js';
import { sharedRepos, waitsFor, waitText } from './sequence.js';
import { afterDeath } from './stalled.js';
import { DEFAULT_WORKER, registerWorker, type WorkerRef, workerOf } from './worker.js';
import { claudeCodeWorker } from './workers/claudeCode.js';

// The work of a thread Mycroft's core speaks for: its work items, and the
// workers that do them. Each item is one order (order.ts) done by one worker
// (worker.ts). The worker's session, results and history are filed under a
// thread of the item's own, kind `item`, under the thread it belongs to; the
// work itself is done in the folder of the thread it belongs to, which every
// piece of that thread shares, so one piece can read what another made
// (sequence.ts says which pieces may be at it at once). A worker is started
// fresh from the order and ended when its piece is done; an item that needs
// another go is given another fresh worker.
//
// This file changes the record and directs workers. It says nothing to the
// operator: what it hands back (`told`) is what happened, for the core to put
// in its own words (core.service.ts).

// The kinds of worker there are. Another kind is another line here.
registerWorker(claudeCodeWorker);

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** Something that happened to a piece of work that the operator should hear of. */
export interface WorkNews {
  item: WorkItemRow;
  /** What happened, as the core is told it. */
  told: string;
  /** Its worker reported findings: the substance of research or a review (the packet's details). */
  findings?: boolean;
}

/** Where a set-aside item's unfinished work was kept. */
export interface Kept {
  /** The folder its worker worked in; null when it never had one. */
  folder: string | null;
  /** How many things are in that folder. */
  files: number;
  /** Commits made to hold what was not committed, one for each repo that had any. */
  commits: { tree: string; branch: string; commit: string; changed: number }[];
}

// Told when something goes wrong with a piece of work outside a turn of the
// core (a worker that could not be started). The core registers itself, so
// this file never imports it.
let trouble: ((threadId: number, news: WorkNews) => void) | null = null;

// Told when a piece of work comes to rest (it finished, stopped on a question
// or a problem, or was set aside): the thread's repos may now be free for its
// finished work to be delivered (deliver.service.ts registers itself).
const rested: ((item: WorkItemRow) => void)[] = [];
const atRest = (item: WorkItemRow): void => {
  for (const told of rested) told(item);
};

// Told whenever a piece of work comes to stand differently (it started, it
// finished, it was set aside): the step of a plan it does follows it
// (plan.service.ts registers itself).
const changed: ((item: WorkItemRow) => void)[] = [];

// Items a start is in hand for, in this process. A start takes a moment (the
// place is made ready, the worker launched and heard from), and nothing else
// may start, or call lost, an item in that moment.
const starting = new Set<number>();

// Workers already told once to hand their work back (by the record of what
// runs them): a second turn that ends with nothing handed back is a problem.
const reminded = new Set<number>();

const REMIND =
  'You have not handed your work back. Call the mycroft report_result tool now: kind "result" with what you did and where it is, or "blocked", "error" or "needs_decision" with why you could not finish. Your work is not seen until you do. If the tool is not available yet, look for it with ToolSearch and try once more.';

const refOf = (item: WorkItemRow): WorkerRef | null =>
  item.workThread_id === null
    ? null
    : {
        item_id: item.id,
        thread_id: item.workThread_id,
        session_id: item.session_id,
        startedAt: item.startedAt,
      };

/**
 * The folder of its own an item from before pieces shared their thread's
 * folder worked in, when it is still there; null for every item since.
 */
const ownFolder = (item: WorkItemRow): string | null => {
  if (item.workThread_id === null) return null;
  const folder = join(workspaceRoot(), `t${item.workThread_id}`);
  return existsSync(folder) ? folder : null;
};

/** The folder an item's work is done in: its thread's, shared with that thread's other pieces. */
const folderOf = (item: WorkItemRow): string | null => {
  const own = ownFolder(item);
  if (own) return own;
  const folder = threadFolder(item.thread_id);
  return existsSync(folder) ? folder : null;
};

/**
 * End an item's worker, if it has one. With `fully`, what the worker started
 * and left running is ended too (the operator stopped, held, restarted or
 * undid the piece, or its worker was lost and another takes its place). A
 * piece that reported by itself is not stopped that way: what it left
 * running may be what it was asked for.
 */
async function endWorker(item: WorkItemRow, fully = false): Promise<void> {
  const ref = refOf(item);
  if (!ref) return;
  if (!fully) {
    await workerOf(item.worker)?.stop(ref);
    return;
  }
  const own = ownFolder(item);
  const all = own ? [] : await workItemService.findForThread(item.thread_id);
  // What was left with no parent in a shared folder cannot be told apart by
  // piece: it is cleared once no other piece is at work there.
  const others = all.some((i) => i.id !== item.id && i.state === 'working');
  const first = all.flatMap((i) => (i.startedAt ? [i.startedAt.getTime()] : []));
  const since =
    first.length > 0 ? new Date(Math.min(...first)) : (item.startedAt ?? item.createdAt);
  const folder = own ?? threadFolder(item.thread_id);
  await workerOf(item.worker)?.stop(ref, { leavings: others ? null : { folder, since } });
}

/** The repos a thread works in, by name: the worktrees in its folder, and its project's repo. */
async function reposOf(thread: { id: number; project_id: number | null }): Promise<string[]> {
  const names = new Set((await repoTrees(thread.id)).map((tree) => basename(tree)));
  if (thread.project_id !== null) {
    const [folder] = await projectFolderService.findForProject(thread.project_id);
    if (folder && (await isRepo(folder.path))) names.add(basename(folder.path));
  }
  return [...names];
}

/**
 * Keep what an item's worker left unfinished, so setting the item aside
 * loses nothing. In a repo, what is not committed is committed on the
 * thread's branch as "Set aside: <title>"; what is in the plain folder stays
 * where it is. Nothing is pushed. Only the repos the piece touches
 * are committed in: what is uncommitted in another is another piece's.
 */
async function keep(item: WorkItemRow): Promise<Kept> {
  const folder = folderOf(item);
  const commits: Kept['commits'] = [];
  const all = await repoTrees(item.thread_id);
  const touched = touchedRepos(
    readOrder(item.order),
    all.map((tree) => basename(tree)),
  );
  const trees = ownFolder(item)
    ? await repoTrees(item.workThread_id as number)
    : all.filter((tree) => touched.includes(basename(tree)));
  for (const tree of trees) {
    const changed = ((await git(tree, 'status', '--porcelain')) ?? '').split('\n').filter(Boolean);
    if (changed.length === 0) continue;
    await git(tree, 'add', '-A');
    await git(tree, 'commit', '--no-verify', '-m', `Set aside: ${item.title}`);
    const commit = await git(tree, 'rev-parse', 'HEAD');
    const branch = (await git(tree, 'rev-parse', '--abbrev-ref', 'HEAD')) ?? '';
    if (commit) commits.push({ tree, branch, commit, changed: changed.length });
  }
  const files = folder ? (await readdir(folder).catch(() => [])).length : 0;
  return { folder, files, commits };
}

/** Where set-aside work was kept, in words; null when it left nothing. */
export function keptText(kept: Kept | null): string | null {
  if (!kept?.folder || (kept.files === 0 && kept.commits.length === 0)) return null;
  const commits = kept.commits.map(
    (c) => `what was not committed is in the commit ${c.commit.slice(0, 8)} on ${c.branch}`,
  );
  return [kept.folder, ...commits].join('; ');
}

/** A stored `setAside`, read back. */
const readKept = (value: unknown): Kept | null => {
  const k = value as Kept | null;
  return k && typeof k === 'object' && Array.isArray(k.commits) ? k : null;
};

async function setState(
  item: WorkItemRow,
  patch: Parameters<typeof workItemService.update>[1],
): Promise<WorkItemRow> {
  const row = await workItemService.update(item.id, patch, await systemActor());
  await threads.announce(item.thread_id);
  if (row && patch.state !== undefined && patch.state !== item.state)
    for (const told of changed) told(row);
  return row ?? item;
}

/** Close or reopen the thread an item's worker works in, so a console shows it as it stands. */
async function closeWorkThread(item: WorkItemRow, closed: boolean): Promise<void> {
  if (item.workThread_id === null) return;
  await threads.update(
    item.workThread_id,
    { closedAt: closed ? new Date() : null, lastActivityAt: new Date() },
    await systemActor(),
  );
  await threads.announce(item.workThread_id);
}

const STATE_OF_PACKET: Record<string, WorkItemRow['state']> = {
  result: 'done',
  needs_decision: 'needs_operator',
  blocked: 'problem',
  error: 'problem',
};

/** Why a piece that waits for a merge still waits; null once the merge is made or no longer coming. */
type MergeWait = (threadId: number) => Promise<string | null>;
let mergeWait: MergeWait | null = null;

export const workService = {
  /** Be asked whether a merge the operator asked for is still on its way (deliver.service.ts). */
  onMergeWait(asked: MergeWait): void {
    mergeWait = asked;
  },

  /**
   * Pieces started by a line that also asked for a merge: each is marked to
   * start after it. Returns why they wait now; null when nothing is on its
   * way to being merged, and they start as usual.
   */
  async afterMerge(threadId: number, itemIds: readonly number[]): Promise<string | null> {
    const why = mergeWait ? await mergeWait(threadId) : null;
    if (why === null) return null;
    for (const id of itemIds) {
      const item = await workItemService.findById(id);
      if (item?.state !== 'waiting') continue;
      await setState(item, { order: { ...readOrder(item.order), afterMerge: true }, note: why });
    }
    return why;
  },

  /** The pieces of a thread that wait for a merge to be made, by title. */
  async heldForMerge(threadId: number): Promise<string[]> {
    return (await workItemService.findForThread(threadId))
      .filter((i) => i.state === 'waiting' && readOrder(i.order).afterMerge)
      .map((i) => i.title);
  },

  /** Be told when something goes wrong with a piece of work outside a turn of the core. */
  onTrouble(told: (threadId: number, news: WorkNews) => void): void {
    trouble = told;
  },

  /** Be told when a piece of work comes to rest. */
  onRest(told: (item: WorkItemRow) => void): void {
    rested.push(told);
  },

  /** Be told when a piece of work comes to stand differently. */
  onChange(told: (item: WorkItemRow) => void): void {
    changed.push(told);
  },

  /** Whether a start of this item is in hand right now. */
  isStarting: (itemId: number): boolean => starting.has(itemId),

  /** An order for a new piece of work in a thread, carrying the thread's brief as it stands. */
  async orderFor(
    threadId: number,
    title: string,
    ask: string,
    more: {
      scratch?: boolean;
      skills?: string[];
      repos?: string[];
      model?: string;
      tell?: boolean;
      line?: number;
      fix?: boolean;
    } = {},
  ): Promise<WorkOrder> {
    const brief = await threadBriefService.findForThread(threadId);
    const amendments = brief ? await briefAmendmentService.findForBrief(brief.id) : [];
    return {
      title,
      ask,
      brief: brief ? { summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => a.text),
      ...(more.scratch ? { scratch: true } : {}),
      ...(!more.scratch && more.repos && more.repos.length > 0 ? { repos: more.repos } : {}),
      ...(more.skills && more.skills.length > 0 ? { skills: more.skills } : {}),
      ...(more.model ? { model: more.model } : {}),
      ...(more.tell ? { tell: true } : {}),
      ...(more.line !== undefined ? { line: more.line } : {}),
      ...(more.fix ? { fix: true } : {}),
    };
  },

  /** The repos a thread works in, by name. */
  reposOf,

  /** The repos of its thread a piece touches, by name; none for a scratch piece. */
  touches: (item: Pick<WorkItemRow, 'order'>, threadRepos: readonly string[]): string[] =>
    touchedRepos(readOrder(item.order), threadRepos),

  /**
   * Repo names as the core gave them, read against what there is: the
   * thread's own repos, and every repo on this machine Mycroft knows a folder
   * for (one of those is brought into the thread when its piece starts). A
   * name that answers to neither is left out and handed back as unknown.
   */
  async namedRepos(
    thread: { id: number; project_id: number | null },
    names: readonly string[],
  ): Promise<{ repos: string[]; unknown: string[] }> {
    const known = [
      ...(await reposOf(thread)),
      ...(await projectFolderService.findAll()).map((f) => basename(f.path)),
    ];
    const repos: string[] = [];
    const unknown: string[] = [];
    for (const name of names) {
      const hit = known.find((k) => k.toLowerCase() === name.trim().toLowerCase());
      if (!hit) unknown.push(name);
      else if (!repos.includes(hit)) repos.push(hit);
    }
    return { repos, unknown };
  },

  /**
   * Add a piece of work to a thread: its order, and a thread of its own for
   * its worker. It stands as waiting until `launch` starts it.
   */
  async add(
    thread: ThreadRow,
    order: WorkOrder,
    replaces_id: number | null = null,
    /** The step of the thread's plan this piece does, when it does one. */
    planStep_id: number | null = null,
  ): Promise<WorkItemRow> {
    const actor = await systemActor();
    const place = await threads.create(
      {
        title: order.title,
        titledByOperator: false,
        pinOrder: null,
        project_id: thread.project_id,
        standing: false,
        summary: null,
        lastActivityAt: new Date(),
        closedAt: null,
        parent_id: thread.id,
        // The thread it belongs to does not wait on it the way a split thread
        // is waited on: the core watches its work item.
        relation: 'aside',
        splitFrom: order.ask,
        splitBy: null,
        owner: 'operator',
        model: thread.model,
        origin: 'mycroft',
        origin_session_id: null,
        purpose: null,
        resultWakes: false,
        // What keeps it out of the operator's way: a console may leave a
        // thread of this kind out, and nothing can be typed into it.
        kind: 'item',
        helperKey: null,
        attention: null,
        stoppedAt: null,
        seenAt: null,
        core: false,
      },
      actor,
    );
    await projectLinksService.inherit(place.id, thread.id, actor);
    const item = await workItemService.create(
      {
        thread_id: thread.id,
        title: order.title,
        order,
        state: 'waiting',
        worker: DEFAULT_WORKER,
        session_id: null,
        packet_id: null,
        replaces_id,
        planStep_id,
        workThread_id: place.id,
        restarts: 0,
        setAside: null,
        note: null,
        startedAt: null,
        finishedAt: null,
        toldAt: null,
      },
      actor,
    );
    await threads.announce(thread.id);
    return item;
  },

  /**
   * Start a waiting item's worker, when there is room for one. Without room
   * it stays waiting, with why on record, and is tried again when room is
   * made. A worker that cannot be started makes the item a problem.
   */
  async launch(
    itemId: number,
    // The operator said /go: start it whatever the limits say.
    anyway = false,
  ): Promise<void> {
    if (starting.has(itemId)) return;
    starting.add(itemId);
    let threadId: number | null = null;
    try {
      const item = await workItemService.findById(itemId);
      if (item?.state !== 'waiting' || item.workThread_id === null) return;
      threadId = item.thread_id;
      const place = await threads.findById(item.workThread_id);
      if (!place) return;
      // Asked for together with a merge that is still on its way: it starts after it.
      if (readOrder(item.order).afterMerge && mergeWait) {
        const why = await mergeWait(item.thread_id);
        if (why !== null) {
          if (item.note !== why) await setState(item, { note: why });
          return;
        }
      }
      // More work at once starts only within the limits the operator keeps.
      const held = anyway ? null : await limitsService.forStart(place);
      if (held) {
        const why = 'wait' in held ? held.wait : held.ask;
        if (item.note !== why) await setState(item, { note: why });
        return;
      }
      // Pieces that touch the same repo go one after the other (sequence.ts).
      const parent = await threads.findById(item.thread_id);
      if (!parent) return;
      const repos = await reposOf(parent);
      // A piece that waits for a merge is not in the queue for its repo: the
      // piece that fixes what stands in the merge's way would wait behind it
      // for good (thread 300, 2026-12-30, CI failed on #653).
      const queued = (await workItemService.findForThread(item.thread_id)).filter(
        (i) =>
          i.id === item.id ||
          !(i.state === 'waiting' && readOrder(i.order).afterMerge && !starting.has(i.id)),
      );
      const all = queued.map((i) => ({
        id: i.id,
        title: i.title,
        state: i.state,
        repos: touchedRepos(readOrder(i.order), repos),
        starting: starting.has(i.id),
      }));
      const mine = all.find((i) => i.id === item.id);
      const before = mine ? waitsFor(mine, all) : null;
      if (before && mine) {
        const why = waitText(before, sharedRepos(mine, before));
        if (item.note !== why) await setState(item, { note: why });
        return;
      }
      const worker = workerOf(item.worker);
      const sessions = await agentSessionService.findForThreads([place.id]);
      const earlier = sessions.length;
      // A worker already there for a piece that stands as waiting: its start
      // was in hand when the server went down, and the record never caught up.
      // It is taken as the piece's worker; a second is never started beside it.
      const there = sessions.filter((s) => s.state !== 'ended').at(-1);
      if (there) {
        await setState(item, {
          state: 'working',
          session_id: there.id,
          startedAt: item.startedAt ?? there.createdAt,
          note: null,
        });
        return;
      }
      const order = readOrder(item.order);
      const started = worker
        ? await worker.start(order, {
            item_id: item.id,
            thread_id: place.id,
            parent_id: item.thread_id,
            parent_title: parent.title,
            project_id: place.project_id,
            // The model the order names, when the operator asked for one; else the thread's.
            model: order.model ?? place.model,
            earlier,
          })
        : { ok: false as const, error: `There is no worker of the kind "${item.worker}".` };
      // It may have been held or set aside while its worker was starting.
      const now = await workItemService.findById(itemId);
      if (now?.state !== 'waiting') {
        if (started.ok && now) await endWorker(now, true);
        return;
      }
      if (!started.ok) {
        const failed = await setState(now, {
          state: 'problem',
          note: `It could not be started: ${started.error.slice(0, 500)}`,
          finishedAt: new Date(),
        });
        trouble?.(failed.thread_id, {
          item: failed,
          told: `The piece of work "${failed.title}" could not be started. ${started.error.slice(0, 500)}`,
        });
        return;
      }
      await setState(now, {
        state: 'working',
        session_id: started.session_id,
        startedAt: new Date(),
        note: null,
      });
    } catch (error) {
      console.error('core could not start a piece of work', itemId, error);
    } finally {
      starting.delete(itemId);
      if (threadId !== null) await threads.announce(threadId);
    }
  },

  /**
   * The operator said /go in the thread: every piece of its work that a limit
   * holds is started now, whatever the limits say. Gives their titles; pieces
   * that wait for something else (a merge, another piece in the same repo)
   * still wait for it.
   */
  async go(threadId: number): Promise<string[]> {
    const held = (await workItemService.findForThread(threadId)).filter(
      (i) => i.state === 'waiting' && isHeldByLimit(i.note),
    );
    for (const item of held) void this.launch(item.id, true);
    return held.map((i) => i.title);
  },

  /** Try again every item that waits to start: room may have been made. */
  async startWaiting(): Promise<void> {
    for (const item of await workItemService.findUnfinished())
      if (item.state === 'waiting' && !starting.has(item.id)) await this.launch(item.id);
  },

  /** Put something more in front of an item's worker while it works. False when it could not be given. */
  async passNote(item: WorkItemRow, text: string): Promise<boolean> {
    const ref = refOf(item);
    if (item.state !== 'working' || !ref) return false;
    const given = await workerOf(item.worker)?.note(
      ref,
      `Mycroft: the operator adds this to the work you are doing ("${item.title}"). Take it in and carry on:\n\n${text}`,
    );
    if (!given) return false;
    // The order is what a fresh worker would be started from: it carries the addition too.
    const order = readOrder(item.order);
    await setState(item, { order: { ...order, ask: `${order.ask}\n\nAdded later: ${text}` } });
    return true;
  },

  /**
   * End an item's worker and set the item aside, keeping what it left
   * unfinished. An item already finished or set aside is left as it is.
   */
  async setAside(item: WorkItemRow, why: string): Promise<{ item: WorkItemRow; kept: Kept }> {
    if (item.state === 'done' || item.state === 'set_aside')
      return {
        item,
        kept: readKept(item.setAside) ?? { folder: folderOf(item), files: 0, commits: [] },
      };
    // Marked first, so its worker's ending is not taken for a loss.
    const aside = await setState(item, { state: 'set_aside', note: why, finishedAt: new Date() });
    await endWorker(aside, true);
    const kept = await keep(aside);
    const row = await setState(aside, { setAside: kept });
    await closeWorkThread(row, true);
    atRest(row);
    return { item: row, kept };
  },

  /**
   * Start a piece of work afresh with a change: the old item is set aside
   * with what it left kept, and a new item takes its place, with an order
   * that carries the change. A finished item stays finished and is only
   * pointed back at.
   */
  async restart(
    thread: ThreadRow,
    item: WorkItemRow,
    change: string,
    /** A new title, when the old one no longer fits what is wanted. */
    title?: string,
    /** Why the old item is set aside, when it is not that what is wanted changed. */
    why = 'Set aside: what is wanted changed.',
    /** The model the fresh piece's worker runs on, when the operator named one; else the old piece's. */
    model?: string,
  ): Promise<{ fresh: WorkItemRow; old: WorkItemRow; kept: Kept }> {
    // What a piece that stopped on a question or a problem left is worth
    // reading; what a piece going the wrong way left is not to be carried on.
    const useful = item.state !== 'working' && item.state !== 'waiting' && item.state !== 'held';
    const { item: old, kept } = await this.setAside(item, why);
    const before = readOrder(item.order);
    const current = await this.orderFor(
      thread.id,
      title ?? (before.title || item.title),
      before.ask,
      {
        ...(before.scratch ? { scratch: true } : {}),
        ...(before.repos ? { repos: before.repos } : {}),
        ...(before.skills ? { skills: before.skills } : {}),
        ...((model ?? before.model) ? { model: (model ?? before.model) as string } : {}),
        ...(before.tell ? { tell: true } : {}),
        ...(before.line !== undefined ? { line: before.line } : {}),
        ...(before.fix ? { fix: true } : {}),
      },
    );
    const order: WorkOrder = {
      ...current,
      change: before.change ? `${before.change}\n\nThen: ${change}` : change,
      replaces: { title: item.title, kept: keptText(kept), useful },
    };
    // It does the same step of the thread's plan as the piece it takes the place of.
    const fresh = await this.add(thread, order, item.id, item.planStep_id);
    return { fresh, old, kept };
  },

  /**
   * Undo the thread's last restart: the item that took another's place is
   * stopped and set aside, and the one it replaced is brought back, with a
   * fresh worker that carries on from what was kept. Null when the thread's
   * newest item did not take the place of one that is set aside.
   */
  async undo(
    thread: ThreadRow,
  ): Promise<{ back: WorkItemRow; dropped: WorkItemRow; kept: Kept } | null> {
    const items = await workItemService.findForThread(thread.id);
    const newest = items.at(-1);
    const original =
      newest?.replaces_id == null ? undefined : items.find((i) => i.id === newest.replaces_id);
    if (!newest || !original || original.state !== 'set_aside' || newest.state === 'set_aside')
      return null;
    const { item: dropped, kept } = await this.setAside(newest, 'Set aside: you undid it.');
    const back = await setState(original, {
      state: 'waiting',
      order: { ...readOrder(original.order), again: 'undone' },
      note: null,
      session_id: null,
      packet_id: null,
      finishedAt: null,
    });
    await closeWorkThread(back, false);
    return { back, dropped, kept };
  },

  /**
   * Hold everything in a thread where it is: every worker is ended, with
   * whatever it left running, and its item marked held. What each had done
   * stays in the folder as it was.
   */
  async hold(thread: ThreadRow): Promise<WorkItemRow[]> {
    const held: WorkItemRow[] = [];
    for (const item of await workItemService.findForThread(thread.id)) {
      if (item.state !== 'working' && item.state !== 'waiting') continue;
      const row = await setState(item, { state: 'held', note: 'Held by you.' });
      await endWorker(row, true);
      held.push(row);
    }
    return held;
  },

  /** Set going again every item of a thread that was held: each waits for a fresh worker. */
  async resume(thread: ThreadRow): Promise<WorkItemRow[]> {
    const going: WorkItemRow[] = [];
    for (const item of await workItemService.findForThread(thread.id)) {
      if (item.state !== 'held') continue;
      const order = readOrder(item.order);
      going.push(
        await setState(item, {
          state: 'waiting',
          // One that had started has work in its folder to carry on from.
          order: item.startedAt ? { ...order, again: 'held' } : order,
          note: null,
          session_id: null,
        }),
      );
    }
    return going;
  },

  /**
   * A worker's packet. Progress is kept on the item as where it stands. A
   * closing packet settles the item (done, a problem, or waiting on the
   * operator), is recorded on it, and ends the worker. Null when it changes
   * nothing the operator needs to hear of.
   */
  async packet(
    session: { id: number; thread_id: number | null },
    packet: { id: number; kind: string; summary: string },
  ): Promise<WorkNews | null> {
    if (session.thread_id === null) return null;
    const item = await workItemService.findForWorkThread(session.thread_id);
    if (!item) return null;
    if (packet.kind === 'progress') {
      if (item.state === 'working')
        await setState(item, { note: packet.summary.slice(0, 500), session_id: session.id });
      return null;
    }
    // Held or set aside in the meantime: what it reports now is kept in the
    // store, and the item stands as the operator left it.
    if (item.state !== 'working' && item.state !== 'waiting') return null;
    const state = STATE_OF_PACKET[packet.kind] ?? 'problem';
    const settled = await setState(item, {
      state,
      packet_id: packet.id,
      session_id: session.id,
      finishedAt: new Date(),
      // A piece that stopped on a question keeps the whole of it: the operator
      // reads it as it was put. PLACEHOLDERS, not measured: both lengths.
      note:
        state === 'done' ? null : packet.summary.slice(0, state === 'needs_operator' ? 4000 : 500),
    });
    reminded.delete(session.id);
    // Ended once its report has been answered: the call it is making now is
    // the one this runs inside.
    void endWorker(settled).catch(() => undefined);
    // A piece that waited for this one to be out of the repo may start now.
    void this.startWaiting().catch(() => undefined);
    if (state === 'done') await closeWorkThread(settled, true);
    atRest(settled);
    const whole = await resultPacketService.findById(packet.id);
    const said = whole
      ? packetText(
          {
            id: whole.id,
            thread_id: whole.thread_id,
            kind: whole.kind,
            summary: whole.summary,
            body: whole.body,
            details: whole.details as PacketDetails | null,
          },
          true,
        )
      : packet.summary;
    const how =
      state === 'done'
        ? 'is finished'
        : state === 'needs_operator'
          ? 'has stopped on something only the operator can settle'
          : 'has stopped with a problem';
    return {
      item: settled,
      told: `The piece of work "${settled.title}" ${how}. What was reported:\n\n${said}`,
      findings: ((whole?.details as PacketDetails | null)?.findings ?? []).length > 0,
    };
  },

  /**
   * What a piece that has come to rest is told of as, read again from the
   * record: for a result that was recorded as the server went down, and never
   * told (recover.ts). Null for a piece that has not come to rest.
   */
  async newsOf(item: WorkItemRow): Promise<WorkNews | null> {
    if (item.state !== 'done' && item.state !== 'problem' && item.state !== 'needs_operator')
      return null;
    const whole =
      item.packet_id === null ? undefined : await resultPacketService.findById(item.packet_id);
    const how =
      item.state === 'done'
        ? 'is finished'
        : item.state === 'needs_operator'
          ? 'has stopped on something only the operator can settle'
          : 'has stopped with a problem';
    const said = whole
      ? packetText({ ...whole, details: whole.details as PacketDetails | null }, true)
      : (item.note ?? '(nothing was reported)');
    return {
      item,
      told: `The piece of work "${item.title}" ${how}. What was reported:\n\n${said}`,
      findings: ((whole?.details as PacketDetails | null)?.findings ?? []).length > 0,
    };
  },

  /** Put on record that the core has dealt with what a piece came to (told it, or by rule said nothing yet). */
  async dealtWith(itemId: number): Promise<void> {
    await workItemService.update(itemId, { toldAt: new Date() }, await systemActor());
  },

  /**
   * The closing packet a piece's worker filed that the piece's record never
   * took in (the server went down as it arrived): the newest one filed under
   * the piece's own thread since its worker started. Null when there is none.
   */
  async strandedPacket(
    item: WorkItemRow,
  ): Promise<{ id: number; kind: string; summary: string; session_id: number | null } | null> {
    if (item.state !== 'working' || item.workThread_id === null) return null;
    const since = item.startedAt?.getTime() ?? 0;
    const closing = (await resultPacketService.findForThreads([item.workThread_id])).filter(
      (p) => p.kind !== 'progress' && p.source === 'agent' && p.createdAt.getTime() >= since,
    );
    const last = closing.at(-1);
    return last
      ? { id: last.id, kind: last.kind, summary: last.summary, session_id: last.session_id }
      : null;
  },

  /**
   * A worker's turn ended. With its work handed back there is nothing to do.
   * With nothing handed back it is told once to do so (`keep`, which keeps
   * its turn going); a second time the item is a problem.
   */
  async turnEnded(
    session: { id: number; thread_id: number | null },
    said: string | null,
  ): Promise<{ keep: string } | WorkNews | null> {
    if (session.thread_id === null) return null;
    const item = await workItemService.findForWorkThread(session.thread_id);
    if (item?.state !== 'working') return null;
    if (!reminded.has(session.id)) {
      reminded.add(session.id);
      return { keep: REMIND };
    }
    reminded.delete(session.id);
    const failed = await setState(item, {
      state: 'problem',
      session_id: session.id,
      finishedAt: new Date(),
      note: 'It stopped without handing its work back.',
    });
    void endWorker(failed).catch(() => undefined);
    atRest(failed);
    return {
      item: failed,
      told: `The piece of work "${failed.title}" stopped without handing its work back, though it was asked to. Its last words were:\n\n${(said ?? '(nothing)').slice(0, 2000)}`,
    };
  },

  /**
   * An item's worker is gone with nothing handed back. The first time, the
   * item is started again from its order with a fresh worker, and nothing is
   * said. After that it is a problem. `sessionId`, when given, is the record
   * of what ended: only the item's own current worker counts.
   */
  async lost(itemId: number, sessionId?: number): Promise<WorkNews | 'restarted' | null> {
    if (starting.has(itemId)) return null;
    const item = await workItemService.findById(itemId);
    if (item?.state !== 'working') return null;
    if (sessionId !== undefined && item.session_id !== sessionId) return null;
    if (afterDeath(item.restarts) === 'restart') {
      const again = await setState(item, {
        state: 'waiting',
        restarts: item.restarts + 1,
        order: { ...readOrder(item.order), again: 'ended' },
        session_id: null,
        note: 'It ended with nothing to show and was started again.',
      });
      // The record of the one that went is closed, so nothing takes it for a
      // worker, and what it left running is ended before another starts.
      await endWorker(item, true);
      void this.launch(again.id);
      return 'restarted';
    }
    const failed = await setState(item, {
      state: 'problem',
      finishedAt: new Date(),
      note: 'It ended twice with nothing to show.',
    });
    await endWorker(failed, true);
    atRest(failed);
    return {
      item: failed,
      told: `The piece of work "${failed.title}" ended twice without handing anything back: once, then again after it was started afresh. It has not been started a third time. Whatever it did is in ${folderOf(failed) ?? 'its folder'}.`,
    };
  },

  /** Whether an item's worker is still there. */
  async alive(item: WorkItemRow): Promise<boolean> {
    const ref = refOf(item);
    if (!ref) return false;
    return (await workerOf(item.worker)?.alive(ref)) ?? false;
  },

  keptOf: (item: WorkItemRow): Kept | null => readKept(item.setAside),
};
