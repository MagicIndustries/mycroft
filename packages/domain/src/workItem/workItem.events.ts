// WorkItem module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface WorkItemEvents {
  'workItem.created': { id: number; actor?: number };
  'workItem.removed': { id: number; actor?: number };
}
