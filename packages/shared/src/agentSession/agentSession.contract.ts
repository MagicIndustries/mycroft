import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { errorBody } from '@hodor/core/contract';
import { ParkedItemSchema } from '../parkedItem/parkedItem.schemas.js';
import { agentSessionContractBase } from './agentSession.contract.base.js';
import {
  AgentSessionSchema,
  BoardSchema,
  ApprovalDecideSchema,
  ApprovalDecidedSchema,
  WorkAskSchema,
  DeployAskSchema,
  DeployPlanSchema,
  SessionParkSchema,
  SessionSeenResultSchema,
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
  board: {
    method: 'GET',
    path: '/console/board',
    responses: { 200: BoardSchema },
  },
  seen: {
    method: 'POST',
    path: '/console/sessions/:id/seen',
    pathParams: sessionId,
    body: c.noBody(),
    responses: { 200: SessionSeenResultSchema, 404: errorBody },
  },
  park: {
    method: 'POST',
    path: '/console/sessions/:id/parked',
    pathParams: sessionId,
    body: SessionParkSchema,
    responses: { 201: ParkedItemSchema, 404: errorBody, 422: errorBody },
  },
  parkedDone: {
    method: 'POST',
    path: '/console/parked/:id/done',
    pathParams: sessionId,
    body: c.noBody(),
    responses: { 200: ParkedItemSchema, 404: errorBody },
  },
  decide: {
    method: 'POST',
    path: '/console/approvals/:id',
    pathParams: sessionId,
    body: ApprovalDecideSchema,
    responses: { 200: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  askWork: {
    method: 'POST',
    path: '/console/work',
    body: WorkAskSchema,
    // 409: no session could be started for it (an untrusted folder, most often).
    responses: { 201: ApprovalDecidedSchema, 404: errorBody, 409: errorBody, 422: errorBody },
  },
  decideWork: {
    method: 'POST',
    path: '/console/work/:id',
    pathParams: sessionId,
    body: ApprovalDecideSchema,
    responses: { 200: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  planDeploy: {
    method: 'POST',
    path: '/console/deployments/plan',
    body: DeployAskSchema,
    // 409: the target's settings cannot produce a plan; the message says what is missing.
    responses: { 200: DeployPlanSchema, 404: errorBody, 409: errorBody },
  },
  askDeploy: {
    method: 'POST',
    path: '/console/deployments',
    body: DeployAskSchema,
    responses: { 201: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  decideDeploy: {
    method: 'POST',
    path: '/console/deployments/:id',
    pathParams: sessionId,
    body: ApprovalDecideSchema,
    responses: { 200: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  decideProposal: {
    method: 'POST',
    path: '/console/proposals/:id',
    pathParams: sessionId,
    body: ApprovalDecideSchema,
    responses: { 200: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  decideAccess: {
    method: 'POST',
    path: '/console/access/:id',
    pathParams: sessionId,
    body: ApprovalDecideSchema,
    responses: { 200: ApprovalDecidedSchema, 404: errorBody, 409: errorBody },
  },
  end: {
    method: 'POST',
    path: '/console/sessions/:id/end',
    pathParams: sessionId,
    body: c.noBody(),
    responses: { 200: AgentSessionSchema, 404: errorBody },
  },
  archive: {
    method: 'POST',
    path: '/console/sessions/:id/archive',
    pathParams: sessionId,
    body: c.noBody(),
    // 409: a session that has not ended cannot be taken off the board.
    responses: { 200: AgentSessionSchema, 404: errorBody, 409: errorBody },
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
