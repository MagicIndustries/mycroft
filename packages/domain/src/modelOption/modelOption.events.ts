// ModelOption module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ModelOptionEvents {
  'modelOption.created': { id: number; actor?: number };
  'modelOption.removed': { id: number; actor?: number };
}
