import { settingContractBase } from './setting.contract.base.js';

// Owned forever. Add custom routes by re-routering:
//   const c = initContract();
//   export const settingContract = c.router({ ...settingContractBase, myRoute: { ... } });

export const settingContract = settingContractBase;
