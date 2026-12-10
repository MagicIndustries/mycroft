import { pgTable, serial, integer, char, timestamp } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

// Opaque bearer sessions: the token itself never touches the database —
// only its sha256 hex digest is stored. Expired rows are dead on arrival.
export const session = pgTable('session', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id')
    .notNull()
    // A live bearer token pointing at a deleted user is the one outcome
    // worth preventing outright, so the session goes with the user.
    .references(() => user.id, { onDelete: 'cascade' }),
  tokenHash: char('tokenHash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expiresAt', { withTimezone: true, mode: 'date' }).notNull(),
  ...audit,
  // The stamp is a reference to who wrote the row: a key, `restrict`, so a
  // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
  auditUser_id: integer('auditUser_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
});

export type SessionRow = typeof session.$inferSelect;
export type SessionInsert = typeof session.$inferInsert;
