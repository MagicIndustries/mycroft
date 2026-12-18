import { repoNeedContractBase } from './repoNeed.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const repoNeedContract = c.router({ ...repoNeedContractBase, myRoute: { ... } });
// Public routes live in repoNeed.public.contract.ts (hodor add model RepoNeed --public <api>).

export const repoNeedContract = repoNeedContractBase;
