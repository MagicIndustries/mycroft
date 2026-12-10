import { pgTable, serial, integer, varchar, jsonb, uniqueIndex } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';

// userId 0 is the app scope (a sentinel, not NULL: MySQL unique indexes
// admit any number of NULLs, which would allow duplicate app rows).
// A user's own settings go with them: identity's user delete clears them
// first. App-scope rows (userId 0) never match a real user (schema-grammar/12).
// hodor-user-owned: userId
export const setting = pgTable(
  'setting',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').notNull().default(0),
    key: varchar('key', { length: 100 }).notNull(),
    value: jsonb('value'),
    ...audit,
    // Who wrote the row: a key to identity's user, `restrict`, where the app
    // has identity; hodor strips it where it does not (identity-keyed-audit/05).
    auditUser_id: integer('auditUser_id')
      .notNull(),
  },
  (table) => [uniqueIndex('setting_scope_key').on(table.userId, table.key)],
);

export type SettingRow = typeof setting.$inferSelect;
export type SettingInsert = typeof setting.$inferInsert;
