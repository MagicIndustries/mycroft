import { and, count, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#db';
import { orchestratorAction, type OrchestratorActionRow } from './orchestratorAction.table.js';
import { orchestratorActionRepositoryBase as base } from './orchestratorAction.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// orchestratorAction table; override base methods by redefining them (base.method() delegates).

export const orchestratorActionRepository = {
  ...base,
  // -- custom queries below --
  /** The latest things done as part of one of Mycroft's own threads, newest first. */
  findLatestForOwnThread(ownThreadId: number, limit: number): Promise<OrchestratorActionRow[]> {
    return db
      .select()
      .from(orchestratorAction)
      .where(eq(orchestratorAction.ownThread_id, ownThreadId))
      .orderBy(desc(orchestratorAction.id))
      .limit(limit);
  },
  /** How many things were done in each of Mycroft's own threads, for each operator's thread they were done for. */
  countByThread(
    ownThreadIds: number[],
  ): Promise<{ ownThread_id: number; thread_id: number | null; actions: number }[]> {
    if (ownThreadIds.length === 0) return Promise.resolve([]);
    return db
      .select({
        ownThread_id: orchestratorAction.ownThread_id,
        thread_id: orchestratorAction.thread_id,
        actions: count(),
      })
      .from(orchestratorAction)
      .where(inArray(orchestratorAction.ownThread_id, ownThreadIds))
      .groupBy(orchestratorAction.ownThread_id, orchestratorAction.thread_id);
  },
  /** What Mycroft did for one operator's thread, of these kinds, oldest first. */
  findOfKindsForThread(
    threadId: number,
    kinds: OrchestratorActionRow['kind'][],
  ): Promise<OrchestratorActionRow[]> {
    return db
      .select()
      .from(orchestratorAction)
      .where(
        and(eq(orchestratorAction.thread_id, threadId), inArray(orchestratorAction.kind, kinds)),
      )
      .orderBy(orchestratorAction.id);
  },
  /** Whether anything was done for these operator's threads; used before one is removed. */
  findForThreads(threadIds: number[]): Promise<OrchestratorActionRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(orchestratorAction)
      .where(
        and(
          isNotNull(orchestratorAction.thread_id),
          inArray(orchestratorAction.thread_id, threadIds),
        ),
      );
  },
};
