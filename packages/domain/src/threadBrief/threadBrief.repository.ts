import { eq } from 'drizzle-orm';
import { db } from '#db';
import { threadBrief, type ThreadBriefRow } from './threadBrief.table.js';
import { threadBriefRepositoryBase as base } from './threadBrief.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadBrief table; override base methods by redefining them (base.method() delegates).

export const threadBriefRepository = {
  ...base,
  // -- custom queries below --
  /** The thread's brief; a thread has at most one. */
  async findForThread(threadId: number): Promise<ThreadBriefRow | undefined> {
    const [row] = await db
      .select()
      .from(threadBrief)
      .where(eq(threadBrief.thread_id, threadId))
      .limit(1);
    return row;
  },
};
