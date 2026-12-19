import { quotaReadingContractBase } from './quotaReading.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const quotaReadingContract = c.router({ ...quotaReadingContractBase, myRoute: { ... } });
// Public routes live in quotaReading.public.contract.ts (hodor add model QuotaReading --public <api>).

export const quotaReadingContract = quotaReadingContractBase;
