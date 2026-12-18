import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type {
  RiskRuleCategory,
  RiskRuleCheck,
  RiskRuleSource,
  RiskRuleStatus,
} from '@app/shared/riskRule/riskRule.constants.js';

export const riskRule = pgTable('risk_rule', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  category: varchar('category', { length: 255 }).$type<RiskRuleCategory>().notNull(),
  tool: text('tool'),
  pattern: text('pattern').notNull(),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  check: varchar('check', { length: 255 }).$type<RiskRuleCheck>().notNull(),
  testCommand: text('test_command'),
  rank: integer('rank').notNull(),
  status: varchar('status', { length: 255 }).$type<RiskRuleStatus>().notNull(),
  source: varchar('source', { length: 255 }).$type<RiskRuleSource>().notNull(),
  reason: text('reason'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type RiskRuleRow = typeof riskRule.$inferSelect;
export type RiskRuleInsert = typeof riskRule.$inferInsert;
