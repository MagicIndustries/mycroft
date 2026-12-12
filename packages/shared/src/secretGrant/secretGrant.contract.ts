import { secretGrantContractBase } from './secretGrant.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const secretGrantContract = c.router({ ...secretGrantContractBase, myRoute: { ... } });
// Public routes live in secretGrant.public.contract.ts (hodor add model SecretGrant --public <api>).

export const secretGrantContract = secretGrantContractBase;
