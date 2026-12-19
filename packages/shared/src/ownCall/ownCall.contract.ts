import { ownCallContractBase } from './ownCall.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const ownCallContract = c.router({ ...ownCallContractBase, myRoute: { ... } });
// Public routes live in ownCall.public.contract.ts (hodor add model OwnCall --public <api>).

export const ownCallContract = ownCallContractBase;
