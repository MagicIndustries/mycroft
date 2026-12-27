import { boolean, pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { PlanStatus } from '@app/shared/plan/plan.constants.js';

export const plan = pgTable('plan', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  draftedBy_id: integer('drafted_by_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  status: varchar('status', { length: 255 }).$type<PlanStatus>().notNull(),
  note: text('note'),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  /**
   * The steps' work is to be put together into one result by the thread that
   * holds the plan (one pull request): the done gate then gives the steps no
   * pull requests of their own (threads/delivery.service.ts).
   */
  combined: boolean('combined').notNull().default(false),
  ...auditColumns({ user: () => user.id }),
});

export type PlanRow = typeof plan.$inferSelect;
export type PlanInsert = typeof plan.$inferInsert;
