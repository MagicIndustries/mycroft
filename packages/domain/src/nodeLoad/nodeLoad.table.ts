import { pgTable, bigint, integer } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { machine } from '../machine/machine.table.js';
import { user } from '../user/user.table.js';

export const nodeLoad = pgTable('node_load', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  machine_id: integer('machine_id')
    .notNull()
    .references(() => machine.id, { onDelete: 'restrict' }),
  cores: integer('cores').notNull(),
  loadPercent: integer('load_percent').notNull(),
  memoryTotalMb: integer('memory_total_mb').notNull(),
  memoryAvailableMb: integer('memory_available_mb'),
  sessionsWorking: integer('sessions_working').notNull(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type NodeLoadRow = typeof nodeLoad.$inferSelect;
export type NodeLoadInsert = typeof nodeLoad.$inferInsert;
