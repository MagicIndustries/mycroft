import { pgTable, bigint, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';

export const machine = pgTable('machine', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  hostname: text('hostname').notNull(),
  // -- domain columns here --
  ...auditColumns(),
});

export type MachineRow = typeof machine.$inferSelect;
export type MachineInsert = typeof machine.$inferInsert;
