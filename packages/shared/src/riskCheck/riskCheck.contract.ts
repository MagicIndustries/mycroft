import { riskCheckContractBase } from './riskCheck.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const riskCheckContract = c.router({ ...riskCheckContractBase, myRoute: { ... } });
// Public routes live in riskCheck.public.contract.ts (hodor add model RiskCheck --public <api>).

export const riskCheckContract = riskCheckContractBase;
