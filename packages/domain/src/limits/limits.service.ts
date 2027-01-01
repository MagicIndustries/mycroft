import { newTokens } from '@app/shared/agentSession/tokenUse.js';
import { type Actor, createSystemActor } from '@hodor/core';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { readUsage } from '../agentSession/transcriptUsage.js';
import { threadService } from '../thread/thread.service.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import { loadService } from '../node/load.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { quotaService } from '../quota/quota.service.js';
import { nodeService } from '../node/node.service.js';
import { recommendNodeLimits } from '../node/recommend.js';
import { settingService } from '../setting/setting.service.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import {
  carriedOnTo,
  type InForce,
  inForce,
  liveInTree,
  splitHeld,
  STARTING_LIMITS,
  startHeld,
} from './limits.js';

// The facts the limits are checked against, read from the records.

/** The thread the operator started that this one came from, and every thread split out of it. */
async function treeOf(
  thread: ThreadRow,
): Promise<{ ids: number[]; threads: ThreadRow[]; depth: number }> {
  let root = thread;
  // How many threads from this one upward were split out by a session.
  let depth = 0;
  let counting = true;
  const seen = new Set([thread.id]);
  for (;;) {
    if (counting && root.origin === 'agent') depth += 1;
    else counting = false;
    if (root.parent_id === null || seen.has(root.parent_id)) break;
    const parent = await threadService.findById(root.parent_id);
    if (!parent) break;
    seen.add(parent.id);
    root = parent;
  }
  const ids = [root.id];
  const threads = [root];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (id === undefined) break;
    for (const child of await threadService.findChildren(id))
      if (!ids.includes(child.id)) {
        ids.push(child.id);
        threads.push(child);
      }
  }
  return { ids, threads, depth };
}

/** Tokens used so far across these threads; a session still going is read from its own record now. */
async function tokensIn(threadIds: number[]): Promise<number> {
  let total = 0;
  for (const s of await agentSessionService.findForThreads(threadIds)) {
    const now =
      s.kind === 'claude_code' && s.state !== 'ended'
        ? await readUsage(s.cwd, s.externalId).catch(() => null)
        : null;
    total += newTokens(
      now ?? {
        input: s.tokensInput,
        cacheWrite: s.tokensCacheWrite,
        cacheRead: s.tokensCacheRead,
        output: s.tokensOutput,
        calls: s.modelCalls,
      },
    );
  }
  return total;
}

// How far the operator has let each thread tree carry on past the token limit
// with /go, by the tree's first thread: an app-wide setting, so it outlives a
// restart and every piece of work started later in the tree is let through too.
const CARRIED_KEY = 'limits.carriedTo';
async function carried(): Promise<Record<string, number>> {
  const kept = (await settingService.forUser())[CARRIED_KEY];
  return kept && typeof kept === 'object' && !Array.isArray(kept)
    ? Object.fromEntries(
        Object.entries(kept).filter((e): e is [string, number] => typeof e[1] === 'number'),
      )
    : {};
}

// One split decision at a time per thread tree: the check and the start it
// allows run together, so two splits asked for at once cannot both pass on
// the same count.
const treeTurns = new Map<number, Promise<unknown>>();

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// The starting limits are made once each, the first time limits are looked at
// after their kind exists. After that they are the operator's: one that was
// retired or deleted is not made again, because which kinds have been seeded
// is itself kept (an app-wide setting), not worked out from the rows left.
const SEEDED_KEY = 'limits.seededKinds';
const FIRST_KINDS = STARTING_LIMITS.map((limit) => limit.kind);
let started: Promise<void> | null = null;
function ensureStarting(): Promise<void> {
  started ??= (async () => {
    const actor = await systemActor();
    const kept = (await settingService.forUser())[SEEDED_KEY];
    // Before the list was kept, the first four were seeded together or not at all.
    const seeded: string[] = Array.isArray(kept)
      ? kept.filter((kind): kind is string => typeof kind === 'string')
      : (await workLimitService.everSeeded()) > 0
        ? [...FIRST_KINDS]
        : [];
    // The limits on this node are recommended from the node itself.
    const here = await nodeService.here(actor);
    const read = await loadService.read(actor);
    const wanted = [
      ...STARTING_LIMITS,
      ...recommendNodeLimits({
        name: here.name,
        cores: read.cores,
        memoryTotalMb: read.memoryTotalMb,
      }),
    ].filter((limit) => !seeded.includes(limit.kind));
    if (wanted.length === 0 && Array.isArray(kept)) return;
    for (const limit of wanted)
      await workLimitService.create({ ...limit, status: 'active', source: 'seed' }, actor);
    await settingService.setApp(
      SEEDED_KEY,
      [...new Set([...seeded, ...wanted.map((limit) => limit.kind)])],
      actor,
    );
  })();
  started.catch(() => {
    started = null;
  });
  return started;
}

/** Sessions working right now, as the records have it. */
const workingNow = async () =>
  (await agentSessionService.findLive()).filter((s) => s.state === 'working').length;

export const limitsService = {
  async inForce(): Promise<InForce> {
    await ensureStarting();
    return inForce(await workLimitService.findAll());
  },

  /** Whether a new session may start for this thread now; see `startHeld`. */
  async forStart(thread: ThreadRow) {
    const limits = await this.inForce();
    const asksNode = limits.node_load_percent || limits.node_memory_free_gb;
    // A session on a Claude account waits when every account is past its
    // spill point. A thread with no model of its own runs on Claude Code.
    const option = thread.model ? await modelOptionService.findByName(thread.model) : null;
    const quota =
      !option || option.runtime === 'claude_code'
        ? ((await quotaService.pickAccount().catch(() => null))?.spill ?? null)
        : null;
    if (!limits.sessions_working && !limits.tokens_per_thread && !asksNode && !quota) return null;
    let working = await workingNow();
    // Before anything is held for want of room, the count is checked against
    // what Claude Code itself says: a session it reports as blocked or idle is
    // not working, whatever its record last heard.
    if (limits.sessions_working && working >= limits.sessions_working.amount) {
      await bridgeService.settleWorking(await systemActor());
      working = await workingNow();
    }
    // A session's count on record is read at the end of each turn, so one in
    // the middle of a turn (the one asking for this split, often) is behind.
    // A session still going is read from its own record now.
    const tree = limits.tokens_per_thread ? await treeOf(thread) : null;
    const treeTokens = tree ? await tokensIn(tree.ids) : 0;
    const carriedTo = tree ? ((await carried())[String(tree.ids[0])] ?? null) : null;
    // A limit on the node's load is checked against a reading taken now, not
    // the last scheduled one, which may be minutes old.
    const read = asksNode ? await loadService.read(await systemActor()) : null;
    const node = read
      ? {
          name: (await nodeService.here(await systemActor())).name,
          loadPercent: read.loadPercent,
          memoryAvailableMb: read.memoryAvailableMb,
        }
      : undefined;
    return startHeld(limits, {
      working,
      treeTokens,
      quota,
      carriedTo,
      ...(node ? { node } : {}),
    });
  },

  /**
   * The operator said /go in this thread: when the token limit is what holds
   * its work, the work is let carry on (see `carriedOnTo`), and so is every
   * piece started after it. Gives how far, or null when that limit holds nothing here.
   */
  async carryOn(thread: ThreadRow, actor: Actor): Promise<number | null> {
    const limit = (await this.inForce()).tokens_per_thread;
    if (!limit) return null;
    const tree = await treeOf(thread);
    const root = String(tree.ids[0]);
    const all = await carried();
    const treeTokens = await tokensIn(tree.ids);
    if (treeTokens < Math.max(limit.amount, all[root] ?? 0)) return null;
    const to = carriedOnTo(treeTokens, limit.amount);
    await settingService.setApp(CARRIED_KEY, { ...all, [root]: to }, actor);
    return to;
  },

  /**
   * Why a session's split out of this thread goes to the operator and does not
   * start by itself; null when it may. A thread in the tree that has not had
   * its first session yet counts as one at work (see `liveInTree`). Call it
   * inside `oneSplitAtATime`, together with the start it allows.
   */
  async forSplit(thread: ThreadRow): Promise<string | null> {
    const limits = await this.inForce();
    const tree = await treeOf(thread);
    const live = limits.sessions_per_thread
      ? liveInTree(tree.threads, await agentSessionService.findForThreads(tree.ids))
      : 0;
    return splitHeld(limits, { depth: tree.depth, live });
  },

  /** Sessions at work or about to be under the tree this thread is in (see `liveInTree`). */
  async liveIn(thread: ThreadRow): Promise<number> {
    const tree = await treeOf(thread);
    return liveInTree(tree.threads, await agentSessionService.findForThreads(tree.ids));
  },

  /**
   * Run a split check and the start it allows with no other split in the same
   * thread tree in between. Do not nest: a call inside `run` for the same tree
   * waits for ever.
   */
  async oneSplitAtATime<T>(thread: ThreadRow, run: () => Promise<T>): Promise<T> {
    const root = (await treeOf(thread)).ids[0] ?? thread.id;
    const before = treeTurns.get(root) ?? Promise.resolve();
    const mine = before.catch(() => undefined).then(run);
    const tail = mine.catch(() => undefined);
    treeTurns.set(root, tail);
    try {
      return await mine;
    } finally {
      if (treeTurns.get(root) === tail) treeTurns.delete(root);
    }
  },

  /**
   * How many sessions are working and how many may (null for no limit), and
   * why a new one would not start now, when it would not: the sessions limit
   * or a limit on the node, against the node's last scheduled reading. Null
   * when one would start.
   */
  async capacity(): Promise<{ working: number; limit: number | null; held: string | null }> {
    const limits = await this.inForce();
    const working = await workingNow();
    const here = await nodeService.here(await systemActor());
    const read = (await loadService.standing()).find((n) => n.machine_id === here.id);
    const held = startHeld(limits, {
      working,
      // A thread's own token limit is about that thread, not about room.
      treeTokens: 0,
      ...(read ? { node: read } : {}),
    });
    return {
      working,
      limit: limits.sessions_working?.amount ?? null,
      held: held && 'wait' in held ? held.wait.replace(/ It starts when .*$/, '') : null,
    };
  },
};
