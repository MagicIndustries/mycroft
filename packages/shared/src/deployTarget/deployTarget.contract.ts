import { deployTargetContractBase } from './deployTarget.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const deployTargetContract = c.router({ ...deployTargetContractBase, myRoute: { ... } });
// Public routes live in deployTarget.public.contract.ts (hodor add model DeployTarget --public <api>).

export const deployTargetContract = deployTargetContractBase;
