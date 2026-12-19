import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { modelTrialContractBase } from './modelTrial.contract.base.js';
import {
  TrialRunSchema,
  TrialStartedSchema,
  TrialViewQuerySchema,
  TrialViewSchema,
} from './trialView.js';

// Owned forever. The base is the record admin; `run` starts a comparison of
// models at being Mycroft's own agent, and `view` reads one back.

const c = initContract();

export const modelTrialContract = c.router({
  ...modelTrialContractBase,
  run: {
    method: 'POST',
    path: '/console/trials/run',
    body: TrialRunSchema,
    responses: { 200: TrialStartedSchema, 404: errorBody },
  },
  view: {
    method: 'GET',
    path: '/console/trials',
    query: TrialViewQuerySchema,
    responses: { 200: TrialViewSchema },
  },
});
