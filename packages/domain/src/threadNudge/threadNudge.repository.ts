import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { db } from '#db';
import { threadNudge, type ThreadNudgeRow } from './threadNudge.table.js';
import { threadNudgeRepositoryBase as base } from './threadNudge.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadNudge table; override base methods by redefining them (base.method() delegates).

export const threadNudgeRepository = {
  ...base,
  // -- custom queries below --
  /** Suggestions still waiting on the operator in these threads, oldest first. */
  findPending(threadIds: number[]): Promise<ThreadNudgeRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(threadNudge)
      .where(and(inArray(threadNudge.thread_id, threadIds), eq(threadNudge.outcome, 'pending')))
      .orderBy(asc(threadNudge.id));
  },
  /** The latest suggestions one operator has been shown and has answered, newest first. */
  findAnswered(userId: number, limit: number): Promise<ThreadNudgeRow[]> {
    return db
      .select()
      .from(threadNudge)
      .where(
        and(
          eq(threadNudge.createdBy, userId),
          eq(threadNudge.source, 'typing'),
          inArray(threadNudge.outcome, ['taken', 'ignored', 'dismissed']),
        ),
      )
      .orderBy(desc(threadNudge.id))
      .limit(limit);
  },
  /** The newest suggestion made from typing in a thread that is no longer waiting. */
  async findLastSettled(threadId: number): Promise<ThreadNudgeRow | undefined> {
    const [row] = await db
      .select()
      .from(threadNudge)
      .where(
        and(
          eq(threadNudge.thread_id, threadId),
          eq(threadNudge.source, 'typing'),
          ne(threadNudge.outcome, 'pending'),
        ),
      )
      .orderBy(desc(threadNudge.id))
      .limit(1);
    return row;
  },
};
