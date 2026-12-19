import { pgTable, bigint, boolean, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const modelTrial = pgTable('model_trial', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  run: text('run').notNull(),
  suite: text('suite').notNull(),
  caseName: text('case_name').notNull(),
  model: text('model').notNull(),
  expected: text('expected').notNull(),
  got: text('got').notNull(),
  ok: boolean('ok').notNull().default(false),
  durationMs: integer('duration_ms').notNull(),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  costMicros: integer('cost_micros'),
  error: text('error'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ModelTrialRow = typeof modelTrial.$inferSelect;
export type ModelTrialInsert = typeof modelTrial.$inferInsert;
