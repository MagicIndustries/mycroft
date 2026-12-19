import { totalTokens } from '@app/shared/agentSession/tokenUse.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { threadService } from '../thread/thread.service.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import { type InForce, inForce, splitHeld, startHeld } from './limits.js';

// The facts the limits are checked against, read from the records.

/** The thread the operator started that this one came from, and every thread split out of it. */
async function treeOf(thread: ThreadRow): Promise<{ ids: number[]; depth: number }> {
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
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (id === undefined) break;
    for (const child of await threadService.findChildren(id))
      if (!ids.includes(child.id)) ids.push(child.id);
  }
  return { ids, depth };
}

export const limitsService = {
  async inForce(): Promise<InForce> {
    return inForce(await workLimitService.findAll());
  },

  /** Whether a new session may start for this thread now; see `startHeld`. */
  async forStart(thread: ThreadRow) {
    const limits = await this.inForce();
    if (!limits.sessions_working && !limits.tokens_per_thread) return null;
    const working = (await agentSessionService.findLive()).filter(
      (s) => s.state === 'working',
    ).length;
    const treeTokens = limits.tokens_per_thread
      ? (await agentSessionService.findForThreads((await treeOf(thread)).ids)).reduce(
          (sum, s) =>
            sum +
            totalTokens({
              input: s.tokensInput,
              cacheWrite: s.tokensCacheWrite,
              cacheRead: s.tokensCacheRead,
              output: s.tokensOutput,
              calls: s.modelCalls,
            }),
          0,
        )
      : 0;
    return startHeld(limits, { working, treeTokens });
  },

  /** Why a session's split out of this thread goes to the operator and does not start by itself; null when it may. */
  async forSplit(thread: ThreadRow): Promise<string | null> {
    const limits = await this.inForce();
    const tree = await treeOf(thread);
    const live = limits.sessions_per_thread
      ? (await agentSessionService.findForThreads(tree.ids)).filter((s) => s.state !== 'ended')
          .length
      : 0;
    return splitHeld(limits, { depth: tree.depth, live });
  },

  /** How many sessions are working, and how many may; null for no limit. */
  async capacity(): Promise<{ working: number; limit: number | null }> {
    const limits = await this.inForce();
    const working = (await agentSessionService.findLive()).filter(
      (s) => s.state === 'working',
    ).length;
    return { working, limit: limits.sessions_working?.amount ?? null };
  },
};
