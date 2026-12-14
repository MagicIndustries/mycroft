import { pgTable, bigint, boolean, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { ThreadEntryKind } from '@app/shared/threadEntry/threadEntry.constants.js';

export const threadEntry = pgTable('thread_entry', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  kind: varchar('kind', { length: 255 }).$type<ThreadEntryKind>().notNull(),
  body: text('body').notNull(),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  outcome: text('outcome'),
  doneAt: timestamp('done_at', { withTimezone: true, mode: 'date' }),
  // Typed with no single thread in focus: it belongs to the general line
  // between the operator and Mycroft as well as to any thread it ended up in.
  viaGeneral: boolean('via_general').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadEntryRow = typeof threadEntry.$inferSelect;
export type ThreadEntryInsert = typeof threadEntry.$inferInsert;
