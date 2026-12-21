import {
  pgTable,
  bigint,
  boolean,
  integer,
  jsonb,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { OperatorQuestionStatus } from '@app/shared/operatorQuestion/operatorQuestion.constants.js';

export const operatorQuestion = pgTable('operator_question', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  question: text('question').notNull(),
  options: jsonb('options').notNull(),
  recommended: varchar('recommended', { length: 64 }),
  blocking: boolean('blocking').notNull().default(false),
  status: varchar('status', { length: 255 }).$type<OperatorQuestionStatus>().notNull(),
  answer: text('answer'),
  answeredAt: timestamp('answered_at', { withTimezone: true, mode: 'date' }),
  outcome: text('outcome'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type OperatorQuestionRow = typeof operatorQuestion.$inferSelect;
export type OperatorQuestionInsert = typeof operatorQuestion.$inferInsert;
