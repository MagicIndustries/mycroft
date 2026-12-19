// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the riskCheck table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const RISK_CHECK_CHECK = ['operator', 'agent', 'tests', 'analyzer', 'none'] as const;
export type RiskCheckCheck = (typeof RISK_CHECK_CHECK)[number];

export const RISK_CHECK_VERDICT = ['pending', 'allowed', 'denied', 'timeout'] as const;
export type RiskCheckVerdict = (typeof RISK_CHECK_VERDICT)[number];

export const RISK_CHECK_DECIDED_BY = ['operator', 'agent', 'tests', 'analyzer'] as const;
export type RiskCheckDecidedBy = (typeof RISK_CHECK_DECIDED_BY)[number];
