// ThreadWorktree module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ThreadWorktreeEvents {
  'threadWorktree.created': { id: number; actor?: number };
  'threadWorktree.removed': { id: number; actor?: number };
}
