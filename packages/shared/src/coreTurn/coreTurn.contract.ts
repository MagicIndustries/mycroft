import { coreTurnContractBase } from './coreTurn.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const coreTurnContract = c.router({ ...coreTurnContractBase, myRoute: { ... } });
// Public routes live in coreTurn.public.contract.ts (hodor add model CoreTurn --public <api>).

export const coreTurnContract = coreTurnContractBase;
