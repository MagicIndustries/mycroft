import { resultPacketContractBase } from './resultPacket.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const resultPacketContract = c.router({ ...resultPacketContractBase, myRoute: { ... } });
// Public routes live in resultPacket.public.contract.ts (hodor add model ResultPacket --public <api>).

export const resultPacketContract = resultPacketContractBase;
