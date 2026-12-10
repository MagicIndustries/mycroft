import { authContractBase } from './auth.contract.base.js';

// Owned forever. Add custom routes by re-routering:
//   const c = initContract();
//   export const authContract = c.router({ ...authContractBase, myRoute: { ... } });

export const authContract = authContractBase;
