// ThreadProject module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadProjectEvents {
  'threadProject.created': { id: number; actor?: number };
  'threadProject.removed': { id: number; actor?: number };
}
