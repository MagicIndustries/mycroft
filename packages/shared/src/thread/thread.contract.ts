import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { threadContractBase } from './thread.contract.base.js';
import {
  ThreadArrangeSchema,
  ThreadSeenSchema,
  KeptListSchema,
  KeptSettleSchema,
  ThreadSeenResultSchema,
  ThreadNudgeAnswerSchema,
  ThreadSaidSchema,
  ThreadSaySchema,
  ThreadsOverviewSchema,
  ThreadSuggestedSchema,
  ThreadSuggestSchema,
  ThreadTreeSchema,
  TreeCommandsQuerySchema,
  TreeCommandsSchema,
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
  // What is being typed, sent while it is typed. The answer is a suggestion to
  // split or rename, or nothing; it never holds a prompt up.
  suggest: {
    method: 'POST',
    path: '/console/suggest',
    body: ThreadSuggestSchema,
    responses: { 200: ThreadSuggestedSchema },
  },
  takeNudge: {
    method: 'POST',
    path: '/console/nudges/take',
    body: ThreadNudgeAnswerSchema,
    responses: { 200: ThreadSaidSchema },
  },
  dropNudge: {
    method: 'POST',
    path: '/console/nudges/drop',
    body: ThreadNudgeAnswerSchema,
    responses: { 200: ThreadSaidSchema },
  },
  // Which threads are pinned to the top of the list, and in what order.
  arrange: {
    method: 'POST',
    path: '/console/arrange',
    body: ThreadArrangeSchema,
    responses: { 200: ThreadSaidSchema },
  },
  // The operator has looked at these threads: their finished marks go.
  seen: {
    method: 'POST',
    path: '/console/seen',
    body: ThreadSeenSchema,
    responses: { 200: ThreadSeenResultSchema },
  },
  // Notes and queued lines nothing has been done with, oldest first.
  kept: {
    method: 'GET',
    path: '/console/kept',
    responses: { 200: KeptListSchema },
  },
  // Start the work a kept item describes, or set it aside.
  settleKept: {
    method: 'POST',
    path: '/console/kept',
    body: KeptSettleSchema,
    responses: { 200: ThreadSaidSchema },
  },
  tree: {
    method: 'GET',
    path: '/console/tree',
    responses: { 200: ThreadTreeSchema },
  },
  treeCommands: {
    method: 'GET',
    path: '/console/tree/commands',
    query: TreeCommandsQuerySchema,
    responses: { 200: TreeCommandsSchema },
  },
});
