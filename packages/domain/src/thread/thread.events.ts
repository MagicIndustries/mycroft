// Thread module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadEvents {
  'thread.created': { id: number; actor?: number };
  'thread.changed': { id: number };
  'thread.removed': { id: number; actor?: number };
}
