import { and, desc, eq } from 'drizzle-orm';
import { db } from '#db';
import { riskCheckRepositoryBase as base } from './riskCheck.repository.base.js';
import { riskCheck, type RiskCheckRow } from './riskCheck.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// riskCheck table; override base methods by redefining them (base.method() delegates).

export const riskCheckRepository = {
  ...base,
  // -- custom queries below --
  /** The latest checks made under one rule, newest first. */
  findForRule(ruleId: number, limit: number): Promise<RiskCheckRow[]> {
    return db
      .select()
      .from(riskCheck)
      .where(eq(riskCheck.rule_id, ruleId))
      .orderBy(desc(riskCheck.id))
      .limit(limit);
  },
  /** The latest time the analyzer let exactly this action through under this rule. */
  findAnalyzedLow(ruleId: number, action: string): Promise<RiskCheckRow | undefined> {
    return db
      .select()
      .from(riskCheck)
      .where(
        and(
          eq(riskCheck.rule_id, ruleId),
          eq(riskCheck.action, action),
          eq(riskCheck.decidedBy, 'analyzer'),
          eq(riskCheck.verdict, 'allowed'),
        ),
      )
      .orderBy(desc(riskCheck.id))
      .limit(1)
      .then((rows) => rows[0]);
  },
  /** The check an approval was opened for. */
  findForApproval(approvalId: number): Promise<RiskCheckRow | undefined> {
    return db
      .select()
      .from(riskCheck)
      .where(eq(riskCheck.approval_id, approvalId))
      .limit(1)
      .then((rows) => rows[0]);
  },
};
