// ThreadBrief module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadBriefEvents {
  'threadBrief.created': { id: number; actor?: number };
  'threadBrief.removed': { id: number; actor?: number };
}
