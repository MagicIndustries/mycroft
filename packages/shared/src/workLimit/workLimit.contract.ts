import { workLimitContractBase } from './workLimit.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const workLimitContract = c.router({ ...workLimitContractBase, myRoute: { ... } });
// Public routes live in workLimit.public.contract.ts (hodor add model WorkLimit --public <api>).

export const workLimitContract = workLimitContractBase;
