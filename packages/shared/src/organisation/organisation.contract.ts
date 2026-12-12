import { organisationContractBase } from './organisation.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const organisationContract = c.router({ ...organisationContractBase, myRoute: { ... } });
// Public routes live in organisation.public.contract.ts (hodor add model Organisation --public <api>).

export const organisationContract = organisationContractBase;
