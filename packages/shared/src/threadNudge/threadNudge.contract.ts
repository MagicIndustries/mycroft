import { threadNudgeContractBase } from './threadNudge.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const threadNudgeContract = c.router({ ...threadNudgeContractBase, myRoute: { ... } });
// Public routes live in threadNudge.public.contract.ts (hodor add model ThreadNudge --public <api>).

export const threadNudgeContract = threadNudgeContractBase;
