import { and, asc, count, desc, eq, inArray, isNull, like } from 'drizzle-orm';
import { db } from '#db';
import { threadEntry, type ThreadEntryRow } from './threadEntry.table.js';
import { threadEntryRepositoryBase as base } from './threadEntry.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadEntry table; override base methods by redefining them (base.method() delegates).

export const threadEntryRepository = {
  ...base,
  // -- custom queries below --
  /** Prompts not yet handed on whose outcome begins with these words, oldest first. */
  findWaitingForRoom(words: string): Promise<ThreadEntryRow[]> {
    return db
      .select()
      .from(threadEntry)
      .where(
        and(
          eq(threadEntry.kind, 'prompt'),
          isNull(threadEntry.doneAt),
          like(threadEntry.outcome, `${words}%`),
        ),
      )
      .orderBy(asc(threadEntry.id));
  },
  /** Who typed the newest line of all; undefined when nothing has been typed. */
  async lastTypedBy(): Promise<number | undefined> {
    const [row] = await db
      .select({ by: threadEntry.createdBy })
      .from(threadEntry)
      .orderBy(desc(threadEntry.id))
      .limit(1);
    return row?.by;
  },
  /** The notes and queued lines nothing has yet been done with, oldest first. */
  findOpenKept(): Promise<ThreadEntryRow[]> {
    return db
      .select()
      .from(threadEntry)
      .where(and(inArray(threadEntry.kind, ['note', 'later']), isNull(threadEntry.doneAt)))
      .orderBy(asc(threadEntry.id));
  },
  /** How many notes are kept and lines queued that nothing has yet been done with. */
  async countOpen(): Promise<{ notes: number; queued: number }> {
    const rows = await db
      .select({ kind: threadEntry.kind, n: count() })
      .from(threadEntry)
      .where(and(inArray(threadEntry.kind, ['note', 'later']), isNull(threadEntry.doneAt)))
      .groupBy(threadEntry.kind);
    const of = (kind: string) => rows.find((r) => r.kind === kind)?.n ?? 0;
    return { notes: of('note'), queued: of('later') };
  },
  /** The lines typed into these threads that nothing has answered yet, oldest first. */
  findUnansweredPrompts(ids: number[]): Promise<ThreadEntryRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(threadEntry)
      .where(
        and(
          inArray(threadEntry.thread_id, ids),
          eq(threadEntry.kind, 'prompt'),
          isNull(threadEntry.doneAt),
        ),
      )
      .orderBy(asc(threadEntry.id));
  },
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
