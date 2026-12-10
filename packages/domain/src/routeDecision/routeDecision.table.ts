import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { modelOption } from '../modelOption/modelOption.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';

export const routeDecision = pgTable('route_decision', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  prompt: text('prompt').notNull(),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  suggested_id: integer('suggested_id').references(() => modelOption.id, { onDelete: 'restrict' }),
  reason: text('reason').notNull(),
  judge: text('judge').notNull(),
  durationMs: integer('duration_ms').notNull(),
  // -- domain columns here --
  ...auditColumns({ tier: 'append-only', user: () => user.id }),
});

export type RouteDecisionRow = typeof routeDecision.$inferSelect;
export type RouteDecisionInsert = typeof routeDecision.$inferInsert;
