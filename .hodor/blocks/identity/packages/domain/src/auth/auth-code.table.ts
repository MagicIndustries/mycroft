import { pgTable, serial, integer, char, timestamp } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

// Single-use cross-surface SSO handoff codes (60s TTL): like sessions and
// reset tokens, only the sha256 digest is stored. Its own table keeps the
// protocols apart — a reset token can never redeem as an SSO code, and
// operators can tell the rows apart at a glance.
export const authCode = pgTable('auth_code', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id')
    .notNull()
    // Single-use and short-lived; it has no meaning without its user.
    .references(() => user.id, { onDelete: 'cascade' }),
  codeHash: char('codeHash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expiresAt', { withTimezone: true, mode: 'date' }).notNull(),
  usedAt: timestamp('usedAt', { withTimezone: true, mode: 'date' }),
  ...audit,
  // The stamp is a reference to who wrote the row: a key, `restrict`, so a
  // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
  auditUser_id: integer('auditUser_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
});

export type AuthCodeRow = typeof authCode.$inferSelect;
export type AuthCodeInsert = typeof authCode.$inferInsert;
