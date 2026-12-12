import { pgTable, bigint, integer, jsonb, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';
import type { ApprovalStatus } from '@app/shared/approval/approval.constants.js';

export const approval = pgTable('approval', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  tool: text('tool').notNull(),
  summary: text('summary').notNull(),
  input: jsonb('input').notNull(),
  status: varchar('status', { length: 255 }).$type<ApprovalStatus>().notNull(),
  message: text('message'),
  decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ApprovalRow = typeof approval.$inferSelect;
export type ApprovalInsert = typeof approval.$inferInsert;
