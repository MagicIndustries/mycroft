// RepoRef module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RepoRefEvents {
  'repoRef.created': { id: number; actor?: number };
  'repoRef.removed': { id: number; actor?: number };
}
