import { asc, eq } from 'drizzle-orm';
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
};
