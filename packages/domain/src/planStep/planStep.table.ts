import { pgTable, bigint, integer, jsonb, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { plan } from '../plan/plan.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { PlanStepState } from '@app/shared/planStep/planStep.constants.js';

export const planStep = pgTable('plan_step', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  plan_id: integer('plan_id')
    .notNull()
    .references(() => plan.id, { onDelete: 'restrict' }),
  key: varchar('key', { length: 64 }).notNull(),
  title: varchar('title', { length: 200 }).notNull(),
  ask: text('ask').notNull(),
  purpose: varchar('purpose', { length: 32 }),
  model: varchar('model', { length: 64 }),
  dependsOn: jsonb('depends_on').$type<string[]>().notNull(),
  // The repos of the thread the step's work touches, by name, when Mycroft's
  // core runs the plan (core/plan.service.ts): none is a step that only reads
  // and writes plain files. Null for a step run as a thread of its own.
  repos: jsonb('repos').$type<string[]>(),
  // Skills from Mycroft's library the step's worker is to read first, by
  // name, when Mycroft's core runs the plan. Null when it names none.
  skills: jsonb('skills').$type<string[]>(),
  state: varchar('state', { length: 255 }).$type<PlanStepState>().notNull(),
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  result: text('result'),
  position: integer('position').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type PlanStepRow = typeof planStep.$inferSelect;
export type PlanStepInsert = typeof planStep.$inferInsert;
