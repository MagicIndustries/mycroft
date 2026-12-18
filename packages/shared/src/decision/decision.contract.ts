import { initContract } from '@ts-rest/core';
import { decisionContractBase } from './decision.contract.base.js';
import { errorBody } from '@hodor/core/contract';
import {
  DecisionCollectedSchema,
  DecisionCollectSchema,
  DecisionViewsSchema,
} from './decisionView.js';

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
  // Read a project's repos for decisions and rules already written down, and
  // put the ones not yet in the register into it, unreviewed.
  collect: {
    method: 'POST',
    path: '/console/decisions/collect',
    body: DecisionCollectSchema,
    responses: { 200: DecisionCollectedSchema, 404: errorBody },
  },
});
