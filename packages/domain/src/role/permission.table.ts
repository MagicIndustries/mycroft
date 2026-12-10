import { pgTable, integer, serial, varchar } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

// Permission names follow the '<resource>:<action>' grammar controllers use
// with actor.can() — e.g. 'todo:create'. The single '*' permission grants all.
export const permission = pgTable('permission', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  ...audit,
  // The stamp is a reference to who wrote the row: a key, `restrict`, so a
  // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
  auditUser_id: integer('auditUser_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
});

export type PermissionRow = typeof permission.$inferSelect;
export type PermissionInsert = typeof permission.$inferInsert;
