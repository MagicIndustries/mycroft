// Plan module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface PlanEvents {
  'plan.created': { id: number; actor?: number };
  'plan.removed': { id: number; actor?: number };
}
