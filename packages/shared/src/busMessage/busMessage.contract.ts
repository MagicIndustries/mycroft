import { busMessageContractBase } from './busMessage.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const busMessageContract = c.router({ ...busMessageContractBase, myRoute: { ... } });
// Public routes live in busMessage.public.contract.ts (hodor add model BusMessage --public <api>).

export const busMessageContract = busMessageContractBase;
