import { instructionPartVersionContractBase } from './instructionPartVersion.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const instructionPartVersionContract = c.router({ ...instructionPartVersionContractBase, myRoute: { ... } });
// Public routes live in instructionPartVersion.public.contract.ts (hodor add model InstructionPartVersion --public <api>).

export const instructionPartVersionContract = instructionPartVersionContractBase;
