import { sessionReplacementContractBase } from './sessionReplacement.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const sessionReplacementContract = c.router({ ...sessionReplacementContractBase, myRoute: { ... } });
// Public routes live in sessionReplacement.public.contract.ts (hodor add model SessionReplacement --public <api>).

export const sessionReplacementContract = sessionReplacementContractBase;
