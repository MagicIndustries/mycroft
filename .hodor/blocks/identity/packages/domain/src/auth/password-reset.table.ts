import { pgTable, serial, integer, char, timestamp } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

// Single-use reset tokens: like sessions, only the sha256 digest is stored.
export const passwordReset = pgTable('password_reset', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id')
    .notNull()
    // Same as a session: a reset token outliving its user is a way in.
    .references(() => user.id, { onDelete: 'cascade' }),
  tokenHash: char('tokenHash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expiresAt', { withTimezone: true, mode: 'date' }).notNull(),
  usedAt: timestamp('usedAt', { withTimezone: true, mode: 'date' }),
  ...audit,
  // The stamp is a reference to who wrote the row: a key, `restrict`, so a
  // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
  auditUser_id: integer('auditUser_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
});

export type PasswordResetRow = typeof passwordReset.$inferSelect;
export type PasswordResetInsert = typeof passwordReset.$inferInsert;
