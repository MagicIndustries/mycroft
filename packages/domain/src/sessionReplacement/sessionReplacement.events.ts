// SessionReplacement module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SessionReplacementEvents {
  'sessionReplacement.created': { id: number; actor?: number };
  'sessionReplacement.removed': { id: number; actor?: number };
}
