import { projectRepoContractBase } from './projectRepo.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const projectRepoContract = c.router({ ...projectRepoContractBase, myRoute: { ... } });
// Public routes live in projectRepo.public.contract.ts (hodor add model ProjectRepo --public <api>).

export const projectRepoContract = projectRepoContractBase;
