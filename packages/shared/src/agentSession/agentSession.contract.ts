import { agentSessionContractBase } from './agentSession.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const agentSessionContract = c.router({ ...agentSessionContractBase, myRoute: { ... } });
// Public routes live in agentSession.public.contract.ts (hodor add model AgentSession --public <api>).

export const agentSessionContract = agentSessionContractBase;
