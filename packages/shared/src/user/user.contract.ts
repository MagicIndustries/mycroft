import { userContractBase } from './user.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const userContract = c.router({ ...userContractBase, myRoute: { ... } });

export const userContract = userContractBase;
