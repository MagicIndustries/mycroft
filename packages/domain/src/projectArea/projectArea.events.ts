// ProjectArea module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ProjectAreaEvents {
  'projectArea.created': { id: number; actor?: number };
  'projectArea.removed': { id: number; actor?: number };
}
