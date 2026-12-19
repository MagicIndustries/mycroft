// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the riskRule table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const RISK_RULE_CATEGORY = [
  'production_change',
  'infrastructure',
  'store_release',
  'third_party_write',
  'other',
] as const;
export type RiskRuleCategory = (typeof RISK_RULE_CATEGORY)[number];

export const RISK_RULE_CHECK = ['operator', 'agent', 'tests', 'analyzer', 'none'] as const;
export type RiskRuleCheck = (typeof RISK_RULE_CHECK)[number];

export const RISK_RULE_STATUS = ['active', 'proposed', 'retired'] as const;
export type RiskRuleStatus = (typeof RISK_RULE_STATUS)[number];

export const RISK_RULE_SOURCE = ['operator', 'mycroft', 'seed'] as const;
export type RiskRuleSource = (typeof RISK_RULE_SOURCE)[number];
