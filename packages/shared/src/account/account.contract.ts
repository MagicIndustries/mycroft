import { accountContractBase } from './account.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const accountContract = c.router({ ...accountContractBase, myRoute: { ... } });
// Public routes live in account.public.contract.ts (hodor add model Account --public <api>).

export const accountContract = accountContractBase;
