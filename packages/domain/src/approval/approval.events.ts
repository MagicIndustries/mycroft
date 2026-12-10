// Approval module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ApprovalEvents {
  'approval.created': { id: number; actor?: number };
  'approval.removed': { id: number; actor?: number };
}
