import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';
import type {
  WorkLimitKind,
  WorkLimitSource,
  WorkLimitStatus,
} from '@app/shared/workLimit/workLimit.constants.js';

export const workLimit = pgTable('work_limit', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  kind: varchar('kind', { length: 255 }).$type<WorkLimitKind>().notNull(),
  amount: integer('amount').notNull(),
  status: varchar('status', { length: 255 }).$type<WorkLimitStatus>().notNull(),
  source: varchar('source', { length: 255 }).$type<WorkLimitSource>().notNull(),
  reason: text('reason'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type WorkLimitRow = typeof workLimit.$inferSelect;
export type WorkLimitInsert = typeof workLimit.$inferInsert;
