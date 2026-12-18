import { asc } from 'drizzle-orm';
import { db } from '#db';
import { riskRuleRepositoryBase as base } from './riskRule.repository.base.js';
import { riskRule, type RiskRuleRow } from './riskRule.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// riskRule table; override base methods by redefining them (base.method() delegates).

export const riskRuleRepository = {
  ...base,
  // -- custom queries below --
  /** Every rule, in the order they are looked through. */
  findAll: (): Promise<RiskRuleRow[]> =>
    db.select().from(riskRule).orderBy(asc(riskRule.rank), asc(riskRule.id)),
};
