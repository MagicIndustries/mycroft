import { and, asc, desc, eq, isNotNull } from 'drizzle-orm';
import { db } from '#db';
import { thread, type ThreadRow } from './thread.table.js';
import { threadRepositoryBase as base } from './thread.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// thread table; override base methods by redefining them (base.method() delegates).

export const threadRepository = {
  ...base,
  // -- custom queries below --
  /** The newest threads first, up to a limit. */
  findRecent: (limit: number): Promise<ThreadRow[]> =>
    db.select().from(thread).orderBy(desc(thread.id)).limit(limit),
  /** The threads pinned to the top of the list, in the operator's order. */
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
  /** The threads that split out of this one, oldest first. */
  findChildren: (parentId: number): Promise<ThreadRow[]> =>
    db.select().from(thread).where(eq(thread.parent_id, parentId)).orderBy(asc(thread.id)),
};
