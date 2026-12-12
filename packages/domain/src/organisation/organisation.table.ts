import { pgTable, bigint, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const organisation = pgTable('organisation', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type OrganisationRow = typeof organisation.$inferSelect;
export type OrganisationInsert = typeof organisation.$inferInsert;
