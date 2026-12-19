// OwnCall module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface OwnCallEvents {
  'ownCall.created': { id: number; actor?: number };
  'ownCall.removed': { id: number; actor?: number };
}
