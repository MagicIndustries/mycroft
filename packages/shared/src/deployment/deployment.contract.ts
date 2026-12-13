import { deploymentContractBase } from './deployment.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const deploymentContract = c.router({ ...deploymentContractBase, myRoute: { ... } });
// Public routes live in deployment.public.contract.ts (hodor add model Deployment --public <api>).

export const deploymentContract = deploymentContractBase;
