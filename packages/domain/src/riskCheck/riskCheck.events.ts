// RiskCheck module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RiskCheckEvents {
  'riskCheck.created': { id: number; actor?: number };
  'riskCheck.removed': { id: number; actor?: number };
}
