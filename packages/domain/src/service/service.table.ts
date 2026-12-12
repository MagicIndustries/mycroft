import { pgTable, bigint, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const service = pgTable('service', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  title: text('title'),
  url: text('url'),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ServiceRow = typeof service.$inferSelect;
export type ServiceInsert = typeof service.$inferInsert;
