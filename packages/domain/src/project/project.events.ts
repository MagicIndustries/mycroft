// Project module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ProjectEvents {
  'project.created': { id: number; actor?: number };
  'project.removed': { id: number; actor?: number };
}
