// Repo module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RepoEvents {
  'repo.created': { id: number; actor?: number };
  'repo.removed': { id: number; actor?: number };
}
