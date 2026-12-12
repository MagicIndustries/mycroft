import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { secret } from '../secret/secret.table.js';
import { user } from '../user/user.table.js';
import type { SecretUseOutcome } from '@app/shared/secretUse/secretUse.constants.js';

export const secretUse = pgTable('secret_use', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  secret_id: integer('secret_id')
    .notNull()
    .references(() => secret.id, { onDelete: 'restrict' }),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  purpose: text('purpose').notNull(),
  outcome: varchar('outcome', { length: 255 }).$type<SecretUseOutcome>().notNull(),
  // -- domain columns here --
  ...auditColumns({ tier: 'append-only', user: () => user.id }),
});

export type SecretUseRow = typeof secretUse.$inferSelect;
export type SecretUseInsert = typeof secretUse.$inferInsert;
