import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { errorBody } from '@hodor/core/contract';
import { agentSessionContractBase } from './agentSession.contract.base.js';
import {
  AgentSessionSchema,
  SessionSendResultSchema,
  SessionSendSchema,
  SessionStartResultSchema,
  SessionStartSchema,
  SessionTimelineQuerySchema,
  SessionTimelineSchema,
} from './agentSession.schemas.js';

// Owned forever. The base is the record admin; the console routes are what a
// person running sessions actually uses: what is live, what happened in one,
// and a way to say something to it.

const c = initContract();
const sessionId = z.object({ id: z.coerce.number().int() });

export const agentSessionContract = c.router({
  ...agentSessionContractBase,
  live: {
    method: 'GET',
    path: '/console/sessions',
    responses: { 200: z.array(AgentSessionSchema) },
  },
  start: {
    method: 'POST',
    path: '/console/sessions',
    body: SessionStartSchema,
    // 409: Claude Code refused to start it (an untrusted folder, most often).
    responses: { 201: SessionStartResultSchema, 404: errorBody, 409: errorBody, 422: errorBody },
  },
  timeline: {
    method: 'GET',
    path: '/console/sessions/:id/timeline',
    pathParams: sessionId,
    query: SessionTimelineQuerySchema,
    responses: { 200: SessionTimelineSchema, 404: errorBody },
  },
  send: {
    method: 'POST',
    path: '/console/sessions/:id/messages',
    pathParams: sessionId,
    body: SessionSendSchema,
    responses: { 200: SessionSendResultSchema, 404: errorBody, 422: errorBody },
  },
});
