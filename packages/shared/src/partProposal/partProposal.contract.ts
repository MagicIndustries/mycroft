import { partProposalContractBase } from './partProposal.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const partProposalContract = c.router({ ...partProposalContractBase, myRoute: { ... } });
// Public routes live in partProposal.public.contract.ts (hodor add model PartProposal --public <api>).

export const partProposalContract = partProposalContractBase;
