// ProjectRepo module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ProjectRepoEvents {
  'projectRepo.created': { id: number; actor?: number };
  'projectRepo.removed': { id: number; actor?: number };
}
