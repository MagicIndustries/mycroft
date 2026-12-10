import { projectFolderContractBase } from './projectFolder.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const projectFolderContract = c.router({ ...projectFolderContractBase, myRoute: { ... } });
// Public routes live in projectFolder.public.contract.ts (hodor add model ProjectFolder --public <api>).

export const projectFolderContract = projectFolderContractBase;
