import { pgTable, bigint, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { secret } from '../secret/secret.table.js';
import { user } from '../user/user.table.js';

export const secretGrant = pgTable('secret_grant', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  secret_id: integer('secret_id')
    .notNull()
    .references(() => secret.id, { onDelete: 'restrict' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  reason: text('reason'),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }),
  revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type SecretGrantRow = typeof secretGrant.$inferSelect;
export type SecretGrantInsert = typeof secretGrant.$inferInsert;
