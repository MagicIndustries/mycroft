import { pgTable, bigint, integer, jsonb, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type {
  DeliveryCheckRun,
  DeliveryChecks,
  DeliveryReviewNotes,
  DeliveryReview,
  DeliveryStage,
} from '@app/shared/delivery/delivery.constants.js';

export const delivery = pgTable('delivery', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  repo: varchar('repo', { length: 200 }).notNull(),
  tree: text('tree').notNull(),
  branch: varchar('branch', { length: 255 }).notNull(),
  stage: varchar('stage', { length: 255 }).$type<DeliveryStage>().notNull(),
  headSha: varchar('head_sha', { length: 64 }),
  prNumber: integer('pr_number'),
  prUrl: text('pr_url'),
  checks: varchar('checks', { length: 255 }).$type<DeliveryChecks>(),
  checkRuns: jsonb('check_runs').$type<DeliveryCheckRun[]>(),
  reviewSha: varchar('review_sha', { length: 64 }),
  review: varchar('review', { length: 255 }).$type<DeliveryReview>(),
  reviewNotes: jsonb('review_notes').$type<DeliveryReviewNotes>(),
  rounds: integer('rounds').notNull(),
  reason: text('reason'),
  deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  /** The branch the pull request is to merge into. */
  base: varchar('base', { length: 255 }).notNull(),
  /** When the delivered commit was pushed: CI is given a while to show up after it. */
  pushedAt: timestamp('pushed_at', { withTimezone: true, mode: 'date' }),
  ...auditColumns({ user: () => user.id }),
});

export type DeliveryRow = typeof delivery.$inferSelect;
export type DeliveryInsert = typeof delivery.$inferInsert;
