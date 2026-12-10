import { pgTable, integer, serial, varchar } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const role = pgTable('role', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  ...audit,
  // The stamp is a reference to who wrote the row: a key, `restrict`, so a
  // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
  auditUser_id: integer('auditUser_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
});

export type RoleRow = typeof role.$inferSelect;
export type RoleInsert = typeof role.$inferInsert;
