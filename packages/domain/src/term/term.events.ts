// Term module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface TermEvents {
  'term.created': { id: number; actor?: number };
  'term.removed': { id: number; actor?: number };
}
