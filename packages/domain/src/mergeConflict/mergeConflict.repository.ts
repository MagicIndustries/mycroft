import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '#db';
import { mergeConflictRepositoryBase as base } from './mergeConflict.repository.base.js';
import { mergeConflict, type MergeConflictRow } from './mergeConflict.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// mergeConflict table; override base methods by redefining them (base.method() delegates).

export const mergeConflictRepository = {
  ...base,
  // -- custom queries below --
  /** Every conflict of one repo that is still open, oldest first. */
  findOpenInFolder(folderId: number): Promise<MergeConflictRow[]> {
    return db
      .select()
      .from(mergeConflict)
      .where(and(eq(mergeConflict.folder_id, folderId), eq(mergeConflict.state, 'open')))
      .orderBy(mergeConflict.id);
  },
  /** Every conflict of a thread's branch with its repo's default branch that is still open, oldest first. */
  findOpenAgainstMain(): Promise<MergeConflictRow[]> {
    return db
      .select()
      .from(mergeConflict)
      .where(and(eq(mergeConflict.against, 'main'), eq(mergeConflict.state, 'open')))
      .orderBy(mergeConflict.id);
  },
  /** Every conflict a thread is on either side of, newest first. */
  findForThread(threadId: number): Promise<MergeConflictRow[]> {
    return db
      .select()
      .from(mergeConflict)
      .where(or(eq(mergeConflict.thread_id, threadId), eq(mergeConflict.otherThread_id, threadId)))
      .orderBy(desc(mergeConflict.id));
  },
  /** Every conflict any of these threads is on either side of, newest first. */
  findForThreads(threadIds: number[]): Promise<MergeConflictRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(mergeConflict)
      .where(
        or(
          inArray(mergeConflict.thread_id, threadIds),
          inArray(mergeConflict.otherThread_id, threadIds),
        ),
      )
      .orderBy(desc(mergeConflict.id));
  },
  /** Every conflict, newest first. */
  findAll: (): Promise<MergeConflictRow[]> =>
    db.select().from(mergeConflict).orderBy(desc(mergeConflict.id)),
};
