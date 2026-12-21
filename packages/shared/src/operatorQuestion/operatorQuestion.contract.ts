import { operatorQuestionContractBase } from './operatorQuestion.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const operatorQuestionContract = c.router({ ...operatorQuestionContractBase, myRoute: { ... } });
// Public routes live in operatorQuestion.public.contract.ts (hodor add model OperatorQuestion --public <api>).

export const operatorQuestionContract = operatorQuestionContractBase;
