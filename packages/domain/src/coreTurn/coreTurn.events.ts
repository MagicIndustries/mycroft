// CoreTurn module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface CoreTurnEvents {
  'coreTurn.created': { id: number; actor?: number };
  'coreTurn.removed': { id: number; actor?: number };
}
