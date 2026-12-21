import { pgTable, bigint, integer, jsonb, text, varchar, boolean } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type {
  ThreadNudgeKind,
  ThreadNudgeOutcome,
  ThreadNudgePurpose,
  ThreadNudgeRelation,
  ThreadNudgeSource,
} from '@app/shared/threadNudge/threadNudge.constants.js';

export const threadNudge = pgTable('thread_nudge', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  kind: varchar('kind', { length: 255 }).$type<ThreadNudgeKind>().notNull(),
  source: varchar('source', { length: 255 }).$type<ThreadNudgeSource>().notNull(),
  title: text('title').notNull(),
  relation: varchar('relation', { length: 255 }).$type<ThreadNudgeRelation>(),
  reason: text('reason'),
  draft: text('draft').notNull(),
  carried: jsonb('carried'),
  outcome: varchar('outcome', { length: 255 }).$type<ThreadNudgeOutcome>().notNull(),
  child_id: integer('child_id').references(() => thread.id, { onDelete: 'restrict' }),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  // The model a session asked for the new thread to run on, when it asked.
  model: text('model'),
  // What a session said the new thread's work is for, when it said.
  purpose: varchar('purpose', { length: 255 }).$type<ThreadNudgePurpose>(),
  // For a split a session proposed: whether the thread's result should wake
  // that session when it finishes (see thread.resultWakes).
  resultWakes: boolean('result_wakes').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadNudgeRow = typeof threadNudge.$inferSelect;
export type ThreadNudgeInsert = typeof threadNudge.$inferInsert;
