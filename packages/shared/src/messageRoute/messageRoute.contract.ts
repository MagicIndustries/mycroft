import { messageRouteContractBase } from './messageRoute.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const messageRouteContract = c.router({ ...messageRouteContractBase, myRoute: { ... } });
// Public routes live in messageRoute.public.contract.ts (hodor add model MessageRoute --public <api>).

export const messageRouteContract = messageRouteContractBase;
