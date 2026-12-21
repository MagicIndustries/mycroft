import { noticeContractBase } from './notice.contract.base.js';

// Owned forever. Add custom (admin) routes by re-routering:
//   const c = initContract();
//   export const noticeContract = c.router({ ...noticeContractBase, myRoute: { ... } });
// Public routes live in notice.public.contract.ts (hodor add model Notice --public <api>).

export const noticeContract = noticeContractBase;
