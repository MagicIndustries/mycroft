import { workRequestContractBase } from './workRequest.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const workRequestContract = c.router({ ...workRequestContractBase, myRoute: { ... } });
// Public routes live in workRequest.public.contract.ts (hodor add model WorkRequest --public <api>).

export const workRequestContract = workRequestContractBase;
