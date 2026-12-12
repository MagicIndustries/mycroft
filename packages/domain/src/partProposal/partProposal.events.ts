// PartProposal module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface PartProposalEvents {
  'partProposal.created': { id: number; actor?: number };
  'partProposal.removed': { id: number; actor?: number };
}
