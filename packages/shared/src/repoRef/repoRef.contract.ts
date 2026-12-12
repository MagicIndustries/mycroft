import { repoRefContractBase } from './repoRef.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const repoRefContract = c.router({ ...repoRefContractBase, myRoute: { ... } });
// Public routes live in repoRef.public.contract.ts (hodor add model RepoRef --public <api>).

export const repoRefContract = repoRefContractBase;
