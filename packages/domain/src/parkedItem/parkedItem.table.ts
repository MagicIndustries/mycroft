import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';
import type {
  ParkedItemStatus,
  ParkedItemTrigger,
} from '@app/shared/parkedItem/parkedItem.constants.js';

export const parkedItem = pgTable('parked_item', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  note: text('note').notNull(),
  trigger: varchar('trigger', { length: 255 }).$type<ParkedItemTrigger>().notNull(),
  status: varchar('status', { length: 255 }).$type<ParkedItemStatus>().notNull(),
  dueAt: timestamp('due_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ParkedItemRow = typeof parkedItem.$inferSelect;
export type ParkedItemInsert = typeof parkedItem.$inferInsert;
