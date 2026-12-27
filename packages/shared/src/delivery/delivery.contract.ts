import { deliveryContractBase } from './delivery.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const deliveryContract = c.router({ ...deliveryContractBase, myRoute: { ... } });
// Public routes live in delivery.public.contract.ts (hodor add model Delivery --public <api>).

export const deliveryContract = deliveryContractBase;
