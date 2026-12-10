import { modelOptionContractBase } from './modelOption.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const modelOptionContract = c.router({ ...modelOptionContractBase, myRoute: { ... } });
// Public routes live in modelOption.public.contract.ts (hodor add model ModelOption --public <api>).

export const modelOptionContract = modelOptionContractBase;
