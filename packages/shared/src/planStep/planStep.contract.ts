import { planStepContractBase } from './planStep.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const planStepContract = c.router({ ...planStepContractBase, myRoute: { ... } });
// Public routes live in planStep.public.contract.ts (hodor add model PlanStep --public <api>).

export const planStepContract = planStepContractBase;
