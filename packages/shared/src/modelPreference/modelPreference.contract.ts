import { modelPreferenceContractBase } from './modelPreference.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const modelPreferenceContract = c.router({ ...modelPreferenceContractBase, myRoute: { ... } });
// Public routes live in modelPreference.public.contract.ts (hodor add model ModelPreference --public <api>).

export const modelPreferenceContract = modelPreferenceContractBase;
