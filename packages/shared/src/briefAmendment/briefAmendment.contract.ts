import { briefAmendmentContractBase } from './briefAmendment.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const briefAmendmentContract = c.router({ ...briefAmendmentContractBase, myRoute: { ... } });
// Public routes live in briefAmendment.public.contract.ts (hodor add model BriefAmendment --public <api>).

export const briefAmendmentContract = briefAmendmentContractBase;
