import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { secret } from '../secret/secret.table.js';
import { user } from '../user/user.table.js';
import type { AccessRequestStatus } from '@app/shared/accessRequest/accessRequest.constants.js';

export const accessRequest = pgTable('access_request', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  secret_id: integer('secret_id')
    .notNull()
    .references(() => secret.id, { onDelete: 'restrict' }),
  reason: text('reason').notNull(),
  status: varchar('status', { length: 255 }).$type<AccessRequestStatus>().notNull(),
  message: text('message'),
  decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type AccessRequestRow = typeof accessRequest.$inferSelect;
export type AccessRequestInsert = typeof accessRequest.$inferInsert;
