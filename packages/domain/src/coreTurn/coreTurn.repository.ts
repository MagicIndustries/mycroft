import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import { db } from '#db';
import { coreTurn, type CoreTurnRow } from './coreTurn.table.js';
import { coreTurnRepositoryBase as base } from './coreTurn.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// coreTurn table; override base methods by redefining them (base.method() delegates).

export const coreTurnRepository = {
  ...base,
  // -- custom queries below --
  /** A thread's newest turns of the core, oldest of them first. */
  async latestForThread(threadId: number, limit: number): Promise<CoreTurnRow[]> {
    const rows = await db
      .select()
      .from(coreTurn)
      .where(eq(coreTurn.thread_id, threadId))
      .orderBy(desc(coreTurn.id))
      .limit(limit);
    return rows.reverse();
  },
  /**
   * A thread's newest turns in which something was said, oldest of them
   * first. A turn that was only put on record (a worker's message dealt with
   * in code, with nothing for the operator) has no reply and is left out.
   */
  async latestSpokenForThread(threadId: number, limit: number): Promise<CoreTurnRow[]> {
    const rows = await db
      .select()
      .from(coreTurn)
      .where(and(eq(coreTurn.thread_id, threadId), ne(coreTurn.reply, '')))
      .orderBy(desc(coreTurn.id))
      .limit(limit);
    return rows.reverse();
  },
  /** Whether a typed line has a turn of the core on record: it was read and answered. */
  async existsForEntry(entryId: number): Promise<boolean> {
    const [row] = await db
      .select({ id: coreTurn.id })
      .from(coreTurn)
      .where(eq(coreTurn.entry_id, entryId))
      .limit(1);
    return row !== undefined;
  },
  /**
   * A thread's newest turns that no typed line set off (a result came back, a
   * problem, a stall), oldest of them first: what the core said by itself.
   */
  async unpromptedForThread(threadId: number, limit: number): Promise<CoreTurnRow[]> {
    const rows = await db
      .select()
      .from(coreTurn)
      .where(
        and(
          eq(coreTurn.thread_id, threadId),
          isNull(coreTurn.entry_id),
          // A turn with nothing said is on record only, and is not shown.
          ne(coreTurn.reply, ''),
        ),
      )
      .orderBy(desc(coreTurn.id))
      .limit(limit);
    return rows.reverse();
  },
};
