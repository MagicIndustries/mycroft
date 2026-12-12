// Service module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ServiceEvents {
  'service.created': { id: number; actor?: number };
  'service.removed': { id: number; actor?: number };
}
