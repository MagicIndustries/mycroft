import { parkedItemContractBase } from './parkedItem.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const parkedItemContract = c.router({ ...parkedItemContractBase, myRoute: { ... } });
// Public routes live in parkedItem.public.contract.ts (hodor add model ParkedItem --public <api>).

export const parkedItemContract = parkedItemContractBase;
