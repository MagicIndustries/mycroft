import { connectionContractBase } from './connection.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const connectionContract = c.router({ ...connectionContractBase, myRoute: { ... } });
// Public routes live in connection.public.contract.ts (hodor add model Connection --public <api>).

export const connectionContract = connectionContractBase;
