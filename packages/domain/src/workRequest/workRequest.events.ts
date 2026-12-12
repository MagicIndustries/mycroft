// WorkRequest module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface WorkRequestEvents {
  'workRequest.created': { id: number; actor?: number };
  'workRequest.removed': { id: number; actor?: number };
}
