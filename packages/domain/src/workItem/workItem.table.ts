import { pgTable, bigint, integer, jsonb, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { resultPacket } from '../resultPacket/resultPacket.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { WorkItemState } from '@app/shared/workItem/workItem.constants.js';

export const workItem = pgTable('work_item', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  order: jsonb('order').notNull(),
  state: varchar('state', { length: 255 }).$type<WorkItemState>().notNull(),
  worker: text('worker').notNull().default('claude_code'),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  packet_id: integer('packet_id').references(() => resultPacket.id, { onDelete: 'restrict' }),
  replaces_id: integer('replaces_id').references((): AnyPgColumn => workItem.id, {
    onDelete: 'restrict',
  }),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type WorkItemRow = typeof workItem.$inferSelect;
export type WorkItemInsert = typeof workItem.$inferInsert;
