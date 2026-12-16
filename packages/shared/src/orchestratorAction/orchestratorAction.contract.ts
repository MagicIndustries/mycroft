import { orchestratorActionContractBase } from './orchestratorAction.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const orchestratorActionContract = c.router({ ...orchestratorActionContractBase, myRoute: { ... } });
// Public routes live in orchestratorAction.public.contract.ts (hodor add model OrchestratorAction --public <api>).

export const orchestratorActionContract = orchestratorActionContractBase;
