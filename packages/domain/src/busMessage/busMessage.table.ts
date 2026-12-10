import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';
import type {
  BusMessageKind,
  BusMessageStatus,
} from '@app/shared/busMessage/busMessage.constants.js';

export const busMessage = pgTable('bus_message', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  toSession_id: integer('to_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  kind: varchar('kind', { length: 255 }).$type<BusMessageKind>().notNull(),
  body: text('body').notNull(),
  status: varchar('status', { length: 255 }).$type<BusMessageStatus>().notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type BusMessageRow = typeof busMessage.$inferSelect;
export type BusMessageInsert = typeof busMessage.$inferInsert;
