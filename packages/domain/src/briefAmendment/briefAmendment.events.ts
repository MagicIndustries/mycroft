// BriefAmendment module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface BriefAmendmentEvents {
  'briefAmendment.created': { id: number; actor?: number };
  'briefAmendment.removed': { id: number; actor?: number };
}
