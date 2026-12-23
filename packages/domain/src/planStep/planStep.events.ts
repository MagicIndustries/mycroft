// PlanStep module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface PlanStepEvents {
  'planStep.created': { id: number; actor?: number };
  'planStep.removed': { id: number; actor?: number };
}
