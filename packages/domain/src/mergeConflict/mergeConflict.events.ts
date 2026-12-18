// MergeConflict module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface MergeConflictEvents {
  'mergeConflict.created': { id: number; actor?: number };
  'mergeConflict.removed': { id: number; actor?: number };
}
