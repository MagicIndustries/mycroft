import { pgTable, bigint, boolean, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const environment = pgTable('environment', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  rank: integer('rank').notNull(),
  needsApproval: boolean('needs_approval').notNull().default(false),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type EnvironmentRow = typeof environment.$inferSelect;
export type EnvironmentInsert = typeof environment.$inferInsert;
