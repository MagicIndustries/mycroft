import { z } from 'zod';
import { ThreadPlanAnswerSchema, ThreadPlanQuerySchema } from './threadPlan.js';
import { QuestionAnswerSchema, QuestionAnsweredSchema } from '../operatorQuestion/question.js';
import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { threadContractBase } from './thread.contract.base.js';
import {
  ThreadArrangeSchema,
  ThreadSeenSchema,
  KeptListSchema,
  FileOpenSchema,
  FileOpenedSchema,
  FileQuerySchema,
  FileViewSchema,
  ThreadOutputsQuerySchema,
  ThreadOutputsSchema,
  KeptSettleSchema,
  NoticeSettleSchema,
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

import { ThreadCoreQuerySchema, ThreadCoreViewSchema } from './threadCore.js';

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
  // The thread's newest plan of steps (threads/plans.service.ts), or none.
  plan: {
    method: 'GET',
    path: '/console/plan',
    query: ThreadPlanQuerySchema,
    responses: { 200: ThreadPlanAnswerSchema },
  },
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
  // Dismiss a notice, or start a thread from it.
  settleNotice: {
    method: 'POST',
    path: '/console/notices',
    body: NoticeSettleSchema,
    responses: { 200: ThreadSaidSchema },
  },
  // The record of a thread Mycroft's core speaks for: its brief, what changed
  // it, and its work items (domain core/core.service.ts). Empty for any other.
  core: {
    method: 'GET',
    path: '/console/core',
    query: ThreadCoreQuerySchema,
    responses: { 200: ThreadCoreViewSchema },
  },
  // What a thread and the threads under it produced, as files.
  outputs: {
    method: 'GET',
    path: '/console/outputs',
    query: ThreadOutputsQuerySchema,
    responses: { 200: ThreadOutputsSchema },
  },
  // A file named in what was said, for the console to show: a picture's own bytes, or what it is.
  file: {
    method: 'GET',
    path: '/console/file',
    query: FileQuerySchema,
    responses: { 200: FileViewSchema, 404: errorBody },
  },
  // Open a file or folder on the machine the server runs on, or show it in the Finder.
  openFile: {
    method: 'POST',
    path: '/console/open',
    body: FileOpenSchema,
    responses: { 200: FileOpenedSchema },
  },
  // The operator answers a question a session asked: an option, or their own words.
  answerQuestion: {
    method: 'POST',
    path: '/console/questions/:id/answer',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: QuestionAnswerSchema,
    responses: { 200: QuestionAnsweredSchema, 404: errorBody },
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
