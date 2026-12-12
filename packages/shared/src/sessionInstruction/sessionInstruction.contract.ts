import { sessionInstructionContractBase } from './sessionInstruction.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const sessionInstructionContract = c.router({ ...sessionInstructionContractBase, myRoute: { ... } });
// Public routes live in sessionInstruction.public.contract.ts (hodor add model SessionInstruction --public <api>).

export const sessionInstructionContract = sessionInstructionContractBase;
