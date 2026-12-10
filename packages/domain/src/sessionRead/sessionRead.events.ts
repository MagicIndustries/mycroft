// SessionRead module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SessionReadEvents {
  'sessionRead.created': { id: number; actor?: number };
  'sessionRead.removed': { id: number; actor?: number };
}
