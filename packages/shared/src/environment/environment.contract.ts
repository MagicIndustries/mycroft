import { environmentContractBase } from './environment.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const environmentContract = c.router({ ...environmentContractBase, myRoute: { ... } });
// Public routes live in environment.public.contract.ts (hodor add model Environment --public <api>).

export const environmentContract = environmentContractBase;
