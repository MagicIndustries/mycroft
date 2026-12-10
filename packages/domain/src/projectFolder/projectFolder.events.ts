// ProjectFolder module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ProjectFolderEvents {
  'projectFolder.created': { id: number; actor?: number };
  'projectFolder.removed': { id: number; actor?: number };
}
