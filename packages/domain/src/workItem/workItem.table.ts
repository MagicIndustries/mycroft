import { pgTable, bigint, integer, jsonb, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { planStep } from '../planStep/planStep.table.js';
import { resultPacket } from '../resultPacket/resultPacket.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { WorkItemState } from '@app/shared/workItem/workItem.constants.js';

export const workItem = pgTable('work_item', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  order: jsonb('order').notNull(),
  state: varchar('state', { length: 255 }).$type<WorkItemState>().notNull(),
  worker: text('worker').notNull().default('claude_code'),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  packet_id: integer('packet_id').references(() => resultPacket.id, { onDelete: 'restrict' }),
  replaces_id: integer('replaces_id').references((): AnyPgColumn => workItem.id, {
    onDelete: 'restrict',
  }),
  // The thread its worker works in: results, folders and delivery are all
  // kept by thread, so each piece of work has one of its own (kind `item`),
  // under the thread it belongs to. Null until its first worker is started.
  workThread_id: integer('work_thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  // The step of the thread's plan this piece does, when the core runs a plan
  // for the thread (core/plan.service.ts): the step stands as its newest piece
  // does. Null for a piece started outside a plan.
  planStep_id: integer('plan_step_id').references(() => planStep.id, { onDelete: 'restrict' }),
  // How many times a worker that ended with nothing to show was started again
  // from the order (core/stalled.ts).
  restarts: integer('restarts').notNull().default(0),
  // Where its unfinished work was kept when it was set aside: the folder, and
  // the commits made to hold what was not committed. Null when never set aside.
  setAside: jsonb('set_aside'),
  // Why it stands as it does, in words: what it waits for, or what went wrong.
  note: text('note'),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
  // When the core dealt with what the piece came to: it told the operator, or
  // decided by rule that nothing was to be said yet (core/telling.ts). Null
  // while the piece has not come to rest, or its result has not been dealt
  // with: a result that arrived as the server went down is found by this and
  // dealt with after the restart (core/recover.ts).
  toldAt: timestamp('told_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type WorkItemRow = typeof workItem.$inferSelect;
export type WorkItemInsert = typeof workItem.$inferInsert;
