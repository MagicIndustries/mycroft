import { pgTable, bigint, boolean, integer, jsonb, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { thread } from '../thread/thread.table.js';
import { threadEntry } from '../threadEntry/threadEntry.table.js';
import { user } from '../user/user.table.js';
import type { CoreTurnTrigger } from '@app/shared/coreTurn/coreTurn.constants.js';

export const coreTurn = pgTable('core_turn', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  trigger: varchar('trigger', { length: 255 }).$type<CoreTurnTrigger>().notNull(),
  entry_id: integer('entry_id').references(() => threadEntry.id, { onDelete: 'restrict' }),
  action: text('action').notNull(),
  understood: text('understood').notNull(),
  reply: text('reply').notNull(),
  calls: jsonb('calls').notNull(),
  model: text('model').notNull(),
  ok: boolean('ok').notNull().default(false),
  durationMs: integer('duration_ms').notNull(),
  // The skill from the library the core was following when this turn ended
  // (core/core.service.ts): a run of turns under one skill carries its text
  // and the conversation so far. Null when none was in use.
  skill: text('skill'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type CoreTurnRow = typeof coreTurn.$inferSelect;
export type CoreTurnInsert = typeof coreTurn.$inferInsert;
