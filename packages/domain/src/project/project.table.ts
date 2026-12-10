import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { machine } from '../machine/machine.table.js';
import { user } from '../user/user.table.js';

export const project = pgTable('project', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  path: text('path').notNull(),
  machine_id: integer('machine_id').references(() => machine.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectRow = typeof project.$inferSelect;
export type ProjectInsert = typeof project.$inferInsert;
