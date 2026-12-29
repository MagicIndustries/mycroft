import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { db } from '#db';
import { thread, type ThreadRow } from './thread.table.js';
import { threadRepositoryBase as base } from './thread.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// thread table; override base methods by redefining them (base.method() delegates).

export const threadRepository = {
  ...base,
  // -- custom queries below --
  /** The newest threads of work first, up to a limit. Helpers are not counted: one busy session would push real work off the list. */
  findRecent: (limit: number): Promise<ThreadRow[]> =>
    db.select().from(thread).where(eq(thread.kind, 'work')).orderBy(desc(thread.id)).limit(limit),
  /** Every helper under these threads, oldest first. */
  findHelpersUnder(parentIds: number[]): Promise<ThreadRow[]> {
    if (parentIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(thread)
      .where(and(eq(thread.kind, 'helper'), inArray(thread.parent_id, parentIds)))
      .orderBy(asc(thread.id));
  },
  /** The thread of one helper of a session, by the id the session knows it by. */
  async findHelper(sessionId: number, key: string): Promise<ThreadRow | undefined> {
    const [row] = await db
      .select()
      .from(thread)
      .where(
        and(
          eq(thread.kind, 'helper'),
          eq(thread.origin_session_id, sessionId),
          eq(thread.helperKey, key),
        ),
      )
      .limit(1);
    return row;
  },
  /** A session's helpers that have not finished. */
  findOpenHelpers: (sessionId: number): Promise<ThreadRow[]> =>
    db
      .select()
      .from(thread)
      .where(
        and(
          eq(thread.kind, 'helper'),
          eq(thread.origin_session_id, sessionId),
          isNull(thread.closedAt),
        ),
      ),
  /** The threads pinned to the top of the list, in the operator's order. */
  /** The open threads Mycroft's core speaks for, oldest first. */
  findOpenCore: (): Promise<ThreadRow[]> =>
    db
      .select()
      .from(thread)
      .where(and(eq(thread.core, true), eq(thread.kind, 'work'), isNull(thread.closedAt)))
      .orderBy(asc(thread.id)),
  findPinned: (): Promise<ThreadRow[]> =>
    db
      .select()
      .from(thread)
      .where(isNotNull(thread.pinOrder))
      .orderBy(asc(thread.pinOrder), asc(thread.id)),
  /** One of Mycroft's own threads, by its title. */
  async findOwn(title: string): Promise<ThreadRow | undefined> {
    const [row] = await db
      .select()
      .from(thread)
      .where(and(eq(thread.owner, 'mycroft'), eq(thread.title, title)))
      .limit(1);
    return row;
  },
  /** The newest thread Mycroft opened for the operator under this title; undefined when there is none. */
  async findLatestFromMycroft(title: string): Promise<ThreadRow | undefined> {
    const [row] = await db
      .select()
      .from(thread)
      .where(
        and(eq(thread.owner, 'operator'), eq(thread.origin, 'mycroft'), eq(thread.title, title)),
      )
      .orderBy(desc(thread.id))
      .limit(1);
    return row;
  },
  /** The threads that split out of this one, oldest first. */
  findChildren: (parentId: number): Promise<ThreadRow[]> =>
    db.select().from(thread).where(eq(thread.parent_id, parentId)).orderBy(asc(thread.id)),
};
