// SessionEvent module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SessionEventEvents {
  'sessionEvent.created': { id: number; actor?: number };
  'sessionEvent.removed': { id: number; actor?: number };
}
