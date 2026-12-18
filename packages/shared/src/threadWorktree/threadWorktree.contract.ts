import { threadWorktreeContractBase } from './threadWorktree.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const threadWorktreeContract = c.router({ ...threadWorktreeContractBase, myRoute: { ... } });
// Public routes live in threadWorktree.public.contract.ts (hodor add model ThreadWorktree --public <api>).

export const threadWorktreeContract = threadWorktreeContractBase;
