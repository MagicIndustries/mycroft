import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { deployTarget } from '../deployTarget/deployTarget.table.js';
import { user } from '../user/user.table.js';
import type { DeploymentState } from '@app/shared/deployment/deployment.constants.js';

export const deployment = pgTable('deployment', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  target_id: integer('target_id')
    .notNull()
    .references(() => deployTarget.id, { onDelete: 'restrict' }),
  ref: text('ref').notNull(),
  releaseId: text('release_id'),
  state: varchar('state', { length: 255 }).$type<DeploymentState>().notNull(),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  reason: text('reason'),
  log: text('log'),
  decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  /** The thread the deployment is for, so it shows there (operations, 2026-12-27). */
  thread_id: integer('thread_id'),
  /** Where its run can be watched (a GitHub Actions run), once known. */
  url: text('url'),
  ...auditColumns({ user: () => user.id }),
});

export type DeploymentRow = typeof deployment.$inferSelect;
export type DeploymentInsert = typeof deployment.$inferInsert;
