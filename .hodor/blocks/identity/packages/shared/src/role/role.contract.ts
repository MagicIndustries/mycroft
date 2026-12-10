import { roleContractBase } from './role.contract.base.js';

// Owned forever. Add custom routes by re-routering:
//   const c = initContract();
//   export const roleContract = c.router({ ...roleContractBase, myRoute: { ... } });

export const roleContract = roleContractBase;
