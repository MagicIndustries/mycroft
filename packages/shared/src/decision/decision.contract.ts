import { initContract } from '@ts-rest/core';
import { decisionContractBase } from './decision.contract.base.js';
import { DecisionViewsSchema } from './decisionView.js';

// Owned forever. The base is the record admin; `views` is what the register
// reads: every decision with the names of its project, repo, thread and session.

const c = initContract();

export const decisionContract = c.router({
  ...decisionContractBase,
  views: {
    method: 'GET',
    path: '/console/decisions',
    responses: { 200: DecisionViewsSchema },
  },
});
