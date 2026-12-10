import { sessionReadContractBase } from './sessionRead.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const sessionReadContract = c.router({ ...sessionReadContractBase, myRoute: { ... } });
// Public routes live in sessionRead.public.contract.ts (hodor add model SessionRead --public <api>).

export const sessionReadContract = sessionReadContractBase;
