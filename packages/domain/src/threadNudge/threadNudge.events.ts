// ThreadNudge module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadNudgeEvents {
  'threadNudge.created': { id: number; actor?: number };
  'threadNudge.removed': { id: number; actor?: number };
}
