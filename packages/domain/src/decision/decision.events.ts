// Decision module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface DecisionEvents {
  'decision.created': { id: number; actor?: number };
  'decision.removed': { id: number; actor?: number };
}
