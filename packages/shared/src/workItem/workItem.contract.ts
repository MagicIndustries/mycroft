import { workItemContractBase } from './workItem.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const workItemContract = c.router({ ...workItemContractBase, myRoute: { ... } });
// Public routes live in workItem.public.contract.ts (hodor add model WorkItem --public <api>).

export const workItemContract = workItemContractBase;
