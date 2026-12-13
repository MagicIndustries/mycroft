import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type { DecisionKind, DecisionReview } from '@app/shared/decision/decision.constants.js';

export const decision = pgTable('decision', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  kind: varchar('kind', { length: 255 }).$type<DecisionKind>().notNull(),
  context: text('context'),
  decision: text('decision').notNull(),
  consequences: text('consequences'),
  source: text('source'),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  review: varchar('review', { length: 255 }).$type<DecisionReview>().notNull(),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type DecisionRow = typeof decision.$inferSelect;
export type DecisionInsert = typeof decision.$inferInsert;
