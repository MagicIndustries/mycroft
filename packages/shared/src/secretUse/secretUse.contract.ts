import { secretUseContractBase } from './secretUse.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const secretUseContract = c.router({ ...secretUseContractBase, myRoute: { ... } });
// Public routes live in secretUse.public.contract.ts (hodor add model SecretUse --public <api>).

export const secretUseContract = secretUseContractBase;
