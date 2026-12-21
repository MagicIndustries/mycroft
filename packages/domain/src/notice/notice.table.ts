import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { NoticeKind, NoticeStatus } from '@app/shared/notice/notice.constants.js';

export const notice = pgTable('notice', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  kind: varchar('kind', { length: 255 }).$type<NoticeKind>().notNull(),
  status: varchar('status', { length: 255 }).$type<NoticeStatus>().notNull(),
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  settledAt: timestamp('settled_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type NoticeRow = typeof notice.$inferSelect;
export type NoticeInsert = typeof notice.$inferInsert;
