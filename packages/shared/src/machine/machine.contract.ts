import { machineContractBase } from './machine.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const machineContract = c.router({ ...machineContractBase, myRoute: { ... } });
// Public routes live in machine.public.contract.ts (hodor add model Machine --public <api>).

export const machineContract = machineContractBase;
