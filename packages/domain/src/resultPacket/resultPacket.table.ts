import { pgTable, bigint, integer, jsonb, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type {
  ResultPacketDetails,
  ResultPacketKind,
  ResultPacketSource,
} from '@app/shared/resultPacket/resultPacket.constants.js';

export const resultPacket = pgTable('result_packet', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  kind: varchar('kind', { length: 255 }).$type<ResultPacketKind>().notNull(),
  source: varchar('source', { length: 255 }).$type<ResultPacketSource>().notNull(),
  summary: text('summary').notNull(),
  body: text('body'),
  details: jsonb('details').$type<ResultPacketDetails>(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ResultPacketRow = typeof resultPacket.$inferSelect;
export type ResultPacketInsert = typeof resultPacket.$inferInsert;
