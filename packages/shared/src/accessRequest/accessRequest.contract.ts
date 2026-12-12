import { accessRequestContractBase } from './accessRequest.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const accessRequestContract = c.router({ ...accessRequestContractBase, myRoute: { ... } });
// Public routes live in accessRequest.public.contract.ts (hodor add model AccessRequest --public <api>).

export const accessRequestContract = accessRequestContractBase;
