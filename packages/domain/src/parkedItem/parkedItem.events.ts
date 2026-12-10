// ParkedItem module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ParkedItemEvents {
  'parkedItem.created': { id: number; actor?: number };
  'parkedItem.removed': { id: number; actor?: number };
}
