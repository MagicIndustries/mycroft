import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { workItem, type WorkItemRow } from './workItem.table.js';
import { workItemRepositoryBase as base } from './workItem.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// workItem table; override base methods by redefining them (base.method() delegates).

export const workItemRepository = {
  ...base,
  // -- custom queries below --
  /** A thread's work items, oldest first. */
  findForThread(threadId: number): Promise<WorkItemRow[]> {
    return db
      .select()
      .from(workItem)
      .where(eq(workItem.thread_id, threadId))
      .orderBy(asc(workItem.id));
  },
  /** The work items of several threads, oldest first. */
  findForThreads(threadIds: number[]): Promise<WorkItemRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(workItem)
      .where(inArray(workItem.thread_id, threadIds))
      .orderBy(asc(workItem.id));
  },
  /** The work item whose worker works in this thread, if it is one's. */
  async findForWorkThread(workThreadId: number): Promise<WorkItemRow | undefined> {
    const [row] = await db
      .select()
      .from(workItem)
      .where(eq(workItem.workThread_id, workThreadId))
      .limit(1);
    return row;
  },
  /** Every work item still to be started or under way, in any thread, oldest first. */
  findUnfinished(): Promise<WorkItemRow[]> {
    return db
      .select()
      .from(workItem)
      .where(inArray(workItem.state, ['waiting', 'working']))
      .orderBy(asc(workItem.id));
  },
};
