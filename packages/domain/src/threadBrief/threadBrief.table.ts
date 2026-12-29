import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';

export const threadBrief = pgTable('thread_brief', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  // One brief a thread: what its work is and what the operator wants, kept
  // current by Mycroft's core (core/core.service.ts).
  thread_id: integer('thread_id')
    .notNull()
    .unique()
    .references(() => thread.id, { onDelete: 'restrict' }),
  summary: text('summary').notNull(),
  wants: text('wants').notNull(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadBriefRow = typeof threadBrief.$inferSelect;
export type ThreadBriefInsert = typeof threadBrief.$inferInsert;
