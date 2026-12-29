import { threadBriefContractBase } from './threadBrief.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const threadBriefContract = c.router({ ...threadBriefContractBase, myRoute: { ... } });
// Public routes live in threadBrief.public.contract.ts (hodor add model ThreadBrief --public <api>).

export const threadBriefContract = threadBriefContractBase;
