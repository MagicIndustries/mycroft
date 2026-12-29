import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { deliveryRepositoryBase as base } from './delivery.repository.base.js';
import { delivery, type DeliveryRow } from './delivery.table.js';
import type { DeliveryStage } from '@app/shared/delivery/delivery.constants.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// delivery table; override base methods by redefining them (base.method() delegates).

export const deliveryRepository = {
  ...base,
  // -- custom queries below --
  /** A thread's deliveries, one per branch it works on, oldest first. */
  findForThread(threadId: number): Promise<DeliveryRow[]> {
    return db
      .select()
      .from(delivery)
      .where(eq(delivery.thread_id, threadId))
      .orderBy(asc(delivery.id));
  },
  /** The deliveries of these threads, oldest first. */
  findForThreads(threadIds: number[]): Promise<DeliveryRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(delivery)
      .where(inArray(delivery.thread_id, threadIds))
      .orderBy(asc(delivery.id));
  },
  /**
   * The delivery of one thread's branch in one repo, by the worktree it is
   * in. A thread has one branch name for every repo it works in, so the
   * branch alone does not say which repo: a thread's second repo was taken
   * for its first, and had no delivery of its own.
   */
  async findForBranch(
    threadId: number,
    branch: string,
    tree: string,
  ): Promise<DeliveryRow | undefined> {
    const [row] = await db
      .select()
      .from(delivery)
      .where(
        and(eq(delivery.thread_id, threadId), eq(delivery.branch, branch), eq(delivery.tree, tree)),
      )
      .limit(1);
    return row;
  },
  /** Every delivery standing at one of these stages, oldest first. */
  findAtStages(stages: readonly DeliveryStage[]): Promise<DeliveryRow[]> {
    return db
      .select()
      .from(delivery)
      .where(inArray(delivery.stage, [...stages]))
      .orderBy(asc(delivery.id));
  },
};
