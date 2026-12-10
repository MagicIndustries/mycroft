import { pgTable, bigint, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const project = pgTable('project', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectRow = typeof project.$inferSelect;
export type ProjectInsert = typeof project.$inferInsert;
