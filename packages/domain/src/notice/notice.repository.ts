import { and, asc, desc, eq } from 'drizzle-orm';
import type { NoticeKind } from '@app/shared/notice/notice.constants.js';
import { db } from '#db';
import { noticeRepositoryBase as base } from './notice.repository.base.js';
import { notice, type NoticeRow } from './notice.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// notice table; override base methods by redefining them (base.method() delegates).

export const noticeRepository = {
  ...base,
  // -- custom queries below --
  /** The notices the operator has not yet dismissed or acted on, oldest first. */
  findOpen(): Promise<NoticeRow[]> {
    return db.select().from(notice).where(eq(notice.status, 'open')).orderBy(asc(notice.id));
  },
  /** The newest notice of a kind, whatever became of it. */
  async findLatest(kind: NoticeKind): Promise<NoticeRow | undefined> {
    const [row] = await db
      .select()
      .from(notice)
      .where(eq(notice.kind, kind))
      .orderBy(desc(notice.id))
      .limit(1);
    return row;
  },
  /** The open notice of a kind, if there is one. */
  async findOpenOf(kind: NoticeKind): Promise<NoticeRow | undefined> {
    const [row] = await db
      .select()
      .from(notice)
      .where(and(eq(notice.kind, kind), eq(notice.status, 'open')))
      .orderBy(desc(notice.id))
      .limit(1);
    return row;
  },
};
