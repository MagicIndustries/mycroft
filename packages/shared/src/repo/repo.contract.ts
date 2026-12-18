import { repoContractBase } from './repo.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const repoContract = c.router({ ...repoContractBase, myRoute: { ... } });
// Public routes live in repo.public.contract.ts (hodor add model Repo --public <api>).

export const repoContract = repoContractBase;
