// RouteDecision module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RouteDecisionEvents {
  'routeDecision.created': { id: number; actor?: number };
  'routeDecision.removed': { id: number; actor?: number };
}
