import { threadEntryContractBase } from './threadEntry.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const threadEntryContract = c.router({ ...threadEntryContractBase, myRoute: { ... } });
// Public routes live in threadEntry.public.contract.ts (hodor add model ThreadEntry --public <api>).

export const threadEntryContract = threadEntryContractBase;
