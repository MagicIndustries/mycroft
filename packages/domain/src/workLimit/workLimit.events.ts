// WorkLimit module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface WorkLimitEvents {
  'workLimit.created': { id: number; actor?: number };
  'workLimit.removed': { id: number; actor?: number };
}
