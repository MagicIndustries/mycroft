import { pgTable, bigint, integer, timestamp } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';

export const sessionRead = pgTable('session_read', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  user_id: integer('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
  seenAt: timestamp('seen_at', { withTimezone: true, mode: 'date' }).notNull(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type SessionReadRow = typeof sessionRead.$inferSelect;
export type SessionReadInsert = typeof sessionRead.$inferInsert;
