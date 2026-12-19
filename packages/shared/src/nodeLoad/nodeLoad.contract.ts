import { nodeLoadContractBase } from './nodeLoad.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const nodeLoadContract = c.router({ ...nodeLoadContractBase, myRoute: { ... } });
// Public routes live in nodeLoad.public.contract.ts (hodor add model NodeLoad --public <api>).

export const nodeLoadContract = nodeLoadContractBase;
