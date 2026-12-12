import { approvalContractBase } from './approval.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const approvalContract = c.router({ ...approvalContractBase, myRoute: { ... } });
// Public routes live in approval.public.contract.ts (hodor add model Approval --public <api>).

export const approvalContract = approvalContractBase;
