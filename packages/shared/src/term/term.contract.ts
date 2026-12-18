import { termContractBase } from './term.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const termContract = c.router({ ...termContractBase, myRoute: { ... } });
// Public routes live in term.public.contract.ts (hodor add model Term --public <api>).

export const termContract = termContractBase;
