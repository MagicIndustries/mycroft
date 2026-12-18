// RepoNeed module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RepoNeedEvents {
  'repoNeed.created': { id: number; actor?: number };
  'repoNeed.removed': { id: number; actor?: number };
}
