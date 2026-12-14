import { pgTable, bigint, boolean, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';

export const thread = pgTable('thread', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  title: text('title').notNull(),
  titledByOperator: boolean('titled_by_operator').notNull().default(false),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  standing: boolean('standing').notNull().default(false),
  summary: text('summary'),
  lastActivityAt: timestamp('last_activity_at', { withTimezone: true, mode: 'date' }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadRow = typeof thread.$inferSelect;
export type ThreadInsert = typeof thread.$inferInsert;
