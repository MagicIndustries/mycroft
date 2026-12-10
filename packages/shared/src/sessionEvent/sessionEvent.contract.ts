import { sessionEventContractBase } from './sessionEvent.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const sessionEventContract = c.router({ ...sessionEventContractBase, myRoute: { ... } });
// Public routes live in sessionEvent.public.contract.ts (hodor add model SessionEvent --public <api>).

export const sessionEventContract = sessionEventContractBase;
