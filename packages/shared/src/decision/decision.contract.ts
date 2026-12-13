import { decisionContractBase } from './decision.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const decisionContract = c.router({ ...decisionContractBase, myRoute: { ... } });
// Public routes live in decision.public.contract.ts (hodor add model Decision --public <api>).

export const decisionContract = decisionContractBase;
