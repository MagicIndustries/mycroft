import { riskRuleContractBase } from './riskRule.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const riskRuleContract = c.router({ ...riskRuleContractBase, myRoute: { ... } });
// Public routes live in riskRule.public.contract.ts (hodor add model RiskRule --public <api>).

export const riskRuleContract = riskRuleContractBase;
