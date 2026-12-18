import { threadProjectContractBase } from './threadProject.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const threadProjectContract = c.router({ ...threadProjectContractBase, myRoute: { ... } });
// Public routes live in threadProject.public.contract.ts (hodor add model ThreadProject --public <api>).

export const threadProjectContract = threadProjectContractBase;
