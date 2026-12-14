import { asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { threadEntry, type ThreadEntryRow } from './threadEntry.table.js';
import { threadEntryRepositoryBase as base } from './threadEntry.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadEntry table; override base methods by redefining them (base.method() delegates).

export const threadEntryRepository = {
  ...base,
  // -- custom queries below --
  /** Everything typed into these threads, oldest first. */
  findForThreads(ids: number[]): Promise<ThreadEntryRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(threadEntry)
      .where(inArray(threadEntry.thread_id, ids))
      .orderBy(asc(threadEntry.id));
  },
  /** The latest lines typed with no thread in focus, oldest first. */
  async findGeneral(limit: number): Promise<ThreadEntryRow[]> {
    const rows = await db
      .select()
      .from(threadEntry)
      .where(eq(threadEntry.viaGeneral, true))
      .orderBy(desc(threadEntry.id))
      .limit(limit);
    return rows.reverse();
  },
};
