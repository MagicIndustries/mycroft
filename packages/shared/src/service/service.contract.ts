import { serviceContractBase } from './service.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const serviceContract = c.router({ ...serviceContractBase, myRoute: { ... } });
// Public routes live in service.public.contract.ts (hodor add model Service --public <api>).

export const serviceContract = serviceContractBase;
