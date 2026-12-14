import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { threadContractBase } from './thread.contract.base.js';
import {
  ThreadSaidSchema,
  ThreadSaySchema,
  ThreadsOverviewSchema,
  ThreadTranscriptQuerySchema,
  ThreadTranscriptSchema,
} from './threadConsole.js';

// Owned forever. The base is the record admin; the console routes are what the
// operator works through: every thread and its state, what was said in one,
// and the one prompt line everything is typed at.

const c = initContract();

export const threadContract = c.router({
  ...threadContractBase,
  overview: {
    method: 'GET',
    path: '/console/threads',
    responses: { 200: ThreadsOverviewSchema },
  },
  transcript: {
    method: 'GET',
    path: '/console/transcript',
    query: ThreadTranscriptQuerySchema,
    responses: { 200: ThreadTranscriptSchema, 404: errorBody },
  },
  say: {
    method: 'POST',
    path: '/console/say',
    body: ThreadSaySchema,
    responses: { 200: ThreadSaidSchema },
  },
});
