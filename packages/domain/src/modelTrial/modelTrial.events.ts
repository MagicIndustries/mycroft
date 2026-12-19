// ModelTrial module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ModelTrialEvents {
  'modelTrial.created': { id: number; actor?: number };
  'modelTrial.removed': { id: number; actor?: number };
}
