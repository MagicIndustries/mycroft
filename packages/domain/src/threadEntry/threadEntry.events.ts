// ThreadEntry module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadEntryEvents {
  'threadEntry.created': { id: number; actor?: number };
  'threadEntry.removed': { id: number; actor?: number };
}
