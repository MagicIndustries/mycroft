import { projectContractBase } from './project.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const projectContract = c.router({ ...projectContractBase, myRoute: { ... } });
// Public routes live in project.public.contract.ts (hodor add model Project --public <api>).

export const projectContract = projectContractBase;
