import { pgTable, bigint, integer, jsonb, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';

export const sessionEvent = pgTable('session_event', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  // -- domain columns here --
  ...auditColumns({ tier: 'append-only', user: () => user.id }),
});

export type SessionEventRow = typeof sessionEvent.$inferSelect;
export type SessionEventInsert = typeof sessionEvent.$inferInsert;
