import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { approval } from '../approval/approval.table.js';
import { riskRule } from '../riskRule/riskRule.table.js';
import { user } from '../user/user.table.js';
import type {
  RiskCheckCheck,
  RiskCheckDecidedBy,
  RiskCheckVerdict,
} from '@app/shared/riskCheck/riskCheck.constants.js';

export const riskCheck = pgTable('risk_check', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  rule_id: integer('rule_id').references(() => riskRule.id, { onDelete: 'restrict' }),
  tool: text('tool').notNull(),
  action: text('action').notNull(),
  check: varchar('check', { length: 255 }).$type<RiskCheckCheck>().notNull(),
  verdict: varchar('verdict', { length: 255 }).$type<RiskCheckVerdict>().notNull(),
  decidedBy: varchar('decided_by', { length: 255 }).$type<RiskCheckDecidedBy>(),
  note: text('note'),
  approval_id: integer('approval_id').references(() => approval.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type RiskCheckRow = typeof riskCheck.$inferSelect;
export type RiskCheckInsert = typeof riskCheck.$inferInsert;
