import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type { WorkRequestState } from '@app/shared/workRequest/workRequest.constants.js';

export const workRequest = pgTable('work_request', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  fromProject_id: integer('from_project_id').references(() => project.id, { onDelete: 'restrict' }),
  toProject_id: integer('to_project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  state: varchar('state', { length: 255 }).$type<WorkRequestState>().notNull(),
  toSession_id: integer('to_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  result: text('result'),
  decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type WorkRequestRow = typeof workRequest.$inferSelect;
export type WorkRequestInsert = typeof workRequest.$inferInsert;
