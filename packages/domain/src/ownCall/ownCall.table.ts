import { pgTable, bigint, boolean, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { OwnCallJob } from '@app/shared/ownCall/ownCall.constants.js';

export const ownCall = pgTable('own_call', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  job: varchar('job', { length: 255 }).$type<OwnCallJob>().notNull(),
  model: text('model').notNull(),
  ok: boolean('ok').notNull().default(false),
  durationMs: integer('duration_ms').notNull(),
  tokensInput: integer('tokens_input').notNull(),
  tokensCacheWrite: integer('tokens_cache_write').notNull(),
  tokensCacheRead: integer('tokens_cache_read').notNull(),
  tokensOutput: integer('tokens_output').notNull(),
  costMicros: integer('cost_micros'),
  error: text('error'),
  // The operator's thread the call was made for; null when it was for none
  // (a line typed to Mycroft, a comparison run, rules read out of a file).
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'set null' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type OwnCallRow = typeof ownCall.$inferSelect;
export type OwnCallInsert = typeof ownCall.$inferInsert;
