import { planContractBase } from './plan.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const planContract = c.router({ ...planContractBase, myRoute: { ... } });
// Public routes live in plan.public.contract.ts (hodor add model Plan --public <api>).

export const planContract = planContractBase;
