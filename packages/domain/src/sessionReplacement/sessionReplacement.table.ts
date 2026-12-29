import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { SessionReplacementOutcome } from '@app/shared/sessionReplacement/sessionReplacement.constants.js';

export const sessionReplacement = pgTable('session_replacement', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  fromSession_id: integer('from_session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  toSession_id: integer('to_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  contextTokens: integer('context_tokens').notNull(),
  limitName: text('limit_name').notNull(),
  limitAmount: integer('limit_amount').notNull(),
  packChars: integer('pack_chars').notNull(),
  outcome: varchar('outcome', { length: 255 }).$type<SessionReplacementOutcome>().notNull(),
  firstCallContext: integer('first_call_context'),
  detail: text('detail'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type SessionReplacementRow = typeof sessionReplacement.$inferSelect;
export type SessionReplacementInsert = typeof sessionReplacement.$inferInsert;
