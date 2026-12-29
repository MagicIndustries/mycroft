import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db } from '#db';
import { threadWorktreeRepositoryBase as base } from './threadWorktree.repository.base.js';
import { threadWorktree, type ThreadWorktreeRow } from './threadWorktree.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadWorktree table; override base methods by redefining them (base.method() delegates).

export const threadWorktreeRepository = {
  ...base,
  // -- custom queries below --
  /** Every worktree whose branch has not been found on its repo's default branch. */
  findUnlanded(): Promise<ThreadWorktreeRow[]> {
    return db
      .select()
      .from(threadWorktree)
      .where(isNull(threadWorktree.landedAt))
      .orderBy(asc(threadWorktree.id));
  },
  /** Every worktree whose branch has landed, oldest first. */
  findLanded(): Promise<ThreadWorktreeRow[]> {
    return db
      .select()
      .from(threadWorktree)
      .where(isNotNull(threadWorktree.landedAt))
      .orderBy(asc(threadWorktree.id));
  },
  /** Every worktree of one repo whose branch has landed, oldest first. */
  findLandedInFolder(folderId: number): Promise<ThreadWorktreeRow[]> {
    return db
      .select()
      .from(threadWorktree)
      .where(and(eq(threadWorktree.folder_id, folderId), isNotNull(threadWorktree.landedAt)))
      .orderBy(asc(threadWorktree.id));
  },
  findForThread(threadId: number): Promise<ThreadWorktreeRow[]> {
    return db
      .select()
      .from(threadWorktree)
      .where(eq(threadWorktree.thread_id, threadId))
      .orderBy(asc(threadWorktree.id));
  },
  findInFolder(threadId: number, folderId: number): Promise<ThreadWorktreeRow | undefined> {
    return db
      .select()
      .from(threadWorktree)
      .where(and(eq(threadWorktree.thread_id, threadId), eq(threadWorktree.folder_id, folderId)))
      .limit(1)
      .then((rows) => rows[0]);
  },
};
