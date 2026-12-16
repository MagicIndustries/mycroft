import { pgTable, bigint, boolean, integer, jsonb, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { OrchestratorActionKind } from '@app/shared/orchestratorAction/orchestratorAction.constants.js';

export const orchestratorAction = pgTable('orchestrator_action', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  kind: varchar('kind', { length: 255 }).$type<OrchestratorActionKind>().notNull(),
  // The one of Mycroft's own threads this was part of.
  ownThread_id: integer('own_thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  // The operator's thread it was done for, when there was one.
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  summary: text('summary').notNull(),
  detail: jsonb('detail'),
  durationMs: integer('duration_ms'),
  failed: boolean('failed').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type OrchestratorActionRow = typeof orchestratorAction.$inferSelect;
export type OrchestratorActionInsert = typeof orchestratorAction.$inferInsert;
