// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the partProposal table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const PART_PROPOSAL_KIND = [
  'rule',
  'notes',
  'reference',
  'skill',
  'agent',
  'playbook',
] as const;
export type PartProposalKind = (typeof PART_PROPOSAL_KIND)[number];

export const PART_PROPOSAL_STATE = ['held', 'accepted', 'declined'] as const;
export type PartProposalState = (typeof PART_PROPOSAL_STATE)[number];
