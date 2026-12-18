// RiskRule module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RiskRuleEvents {
  'riskRule.created': { id: number; actor?: number };
  'riskRule.removed': { id: number; actor?: number };
}
