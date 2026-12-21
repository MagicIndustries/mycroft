import { pgTable, bigint, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';
import type {
  MessageRouteKind,
  MessageRouteShowIn,
  MessageRouteStatus,
  MessageRouteWake,
} from '@app/shared/messageRoute/messageRoute.constants.js';

export const messageRoute = pgTable('message_route', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  kind: varchar('kind', { length: 255 }).$type<MessageRouteKind>().notNull(),
  topic: varchar('topic', { length: 64 }),
  showIn: varchar('show_in', { length: 255 }).$type<MessageRouteShowIn>().notNull(),
  wake: varchar('wake', { length: 255 }).$type<MessageRouteWake>().notNull(),
  status: varchar('status', { length: 255 }).$type<MessageRouteStatus>().notNull(),
  reason: text('reason').notNull(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type MessageRouteRow = typeof messageRoute.$inferSelect;
export type MessageRouteInsert = typeof messageRoute.$inferInsert;
