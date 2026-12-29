import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { BridgeQuestionAskSchema } from '../operatorQuestion/question.js';
import {
  PacketReadResultSchema,
  PacketReadSchema,
  PacketReportSchema,
} from '../resultPacket/resultPacket.schemas.js';
import { errorBody } from '@hodor/core/contract';
import {
  BridgeHelloSchema,
  BridgeHookBodySchema,
  BridgeHookResultSchema,
  BridgeNoteSchema,
  BridgeAccessAnswerSchema,
  BridgeAccessAskSchema,
  BridgeAccessItemSchema,
  BridgeAccessListSchema,
  BridgePartItemSchema,
  BridgeWorkAskSchema,
  BridgeWorkFinishSchema,
  BridgeWorkProjectSchema,
  BridgeConflictAskSchema,
  BridgeConflictReportSchema,
  BridgeDecisionSchema,
  BridgeDeployAskSchema,
  BridgeDeployStatusSchema,
  BridgePartProposeSchema,
  BridgeWorkProjectsSchema,
  BridgePartReadSchema,
  BridgeSplitProposeSchema,
  BridgePlanProposeSchema,
  BridgePlanAmendSchema,
  BridgePartsListSchema,
  BridgeAccessRunSchema,
  BridgeReportResultSchema,
  BridgeReportSchema,
  BridgeSendResultSchema,
  BridgeSendSchema,
  BridgeSessionSchema,
} from './bridge.schemas.js';

const c = initContract();

// Called by machines, not people: every route needs the node token.
export const bridgeContract = c.router({
  hook: {
    method: 'POST',
    path: '/bridge/hooks/:event',
    pathParams: z.object({ event: z.string().min(1).max(64) }),
    body: BridgeHookBodySchema,
    responses: { 200: BridgeHookResultSchema, 401: errorBody },
  },
  send: {
    method: 'POST',
    path: '/bridge/messages',
    body: BridgeSendSchema,
    responses: { 200: BridgeSendResultSchema, 401: errorBody, 404: errorBody },
  },
  report: {
    method: 'POST',
    path: '/bridge/reports',
    body: BridgeReportSchema,
    responses: { 201: BridgeReportResultSchema, 401: errorBody },
  },
  // A result packet from a session (report_result), and packets read back
  // from the store (read_packets).
  packet: {
    method: 'POST',
    path: '/bridge/packets',
    body: PacketReportSchema,
    responses: {
      201: z.object({ id: z.number().int(), packet: z.number().int().nullable() }),
      401: errorBody,
    },
  },
  packetsRead: {
    method: 'POST',
    path: '/bridge/packets/read',
    body: PacketReadSchema,
    responses: { 200: PacketReadResultSchema, 401: errorBody, 404: errorBody },
  },
  note: {
    method: 'POST',
    path: '/bridge/notes',
    body: BridgeNoteSchema,
    responses: { 204: c.noBody(), 401: errorBody, 404: errorBody },
  },
  hello: {
    method: 'POST',
    path: '/bridge/hello',
    body: BridgeHelloSchema,
    responses: { 204: c.noBody(), 401: errorBody },
  },
  accessList: {
    method: 'POST',
    path: '/bridge/access/list',
    body: BridgeAccessListSchema,
    responses: { 200: z.array(BridgeAccessItemSchema), 401: errorBody, 404: errorBody },
  },
  accessAsk: {
    method: 'POST',
    path: '/bridge/access/requests',
    body: BridgeAccessAskSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  accessRun: {
    method: 'POST',
    path: '/bridge/access/run',
    body: BridgeAccessRunSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  connections: {
    method: 'POST',
    path: '/bridge/connections/list',
    body: BridgePartsListSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  repoSetup: {
    method: 'POST',
    path: '/bridge/repo/setup',
    body: BridgePartsListSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  reposList: {
    method: 'POST',
    path: '/bridge/repos/list',
    body: BridgePartsListSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  reposBring: {
    method: 'POST',
    path: '/bridge/repos/bring',
    body: BridgePartReadSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  splitPropose: {
    method: 'POST',
    path: '/bridge/threads/split',
    body: BridgeSplitProposeSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  planPropose: {
    method: 'POST',
    path: '/bridge/plans',
    body: BridgePlanProposeSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  planAmend: {
    method: 'POST',
    path: '/bridge/plans/amend',
    body: BridgePlanAmendSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  partsList: {
    method: 'POST',
    path: '/bridge/parts/list',
    body: BridgePartsListSchema,
    responses: { 200: z.array(BridgePartItemSchema), 401: errorBody, 404: errorBody },
  },
  partRead: {
    method: 'POST',
    path: '/bridge/parts/read',
    body: BridgePartReadSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  partPropose: {
    method: 'POST',
    path: '/bridge/parts/propose',
    body: BridgePartProposeSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  deployTargets: {
    method: 'POST',
    path: '/bridge/deploy/targets',
    body: BridgeWorkProjectsSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  deployAsk: {
    method: 'POST',
    path: '/bridge/deploy/requests',
    body: BridgeDeployAskSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  deployStatus: {
    method: 'POST',
    path: '/bridge/deploy/status',
    body: BridgeDeployStatusSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  decisionRecord: {
    method: 'POST',
    path: '/bridge/decisions',
    body: BridgeDecisionSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  decisionList: {
    method: 'POST',
    path: '/bridge/decisions/list',
    body: BridgeWorkProjectsSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  conflictReport: {
    method: 'POST',
    path: '/bridge/conflicts/report',
    body: BridgeConflictReportSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  // A session puts a question to the operator, with options Mycroft can act on.
  questionAsk: {
    method: 'POST',
    path: '/bridge/questions',
    body: BridgeQuestionAskSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  conflictAsk: {
    method: 'POST',
    path: '/bridge/conflicts/ask',
    body: BridgeConflictAskSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  workProjects: {
    method: 'POST',
    path: '/bridge/work/projects',
    body: BridgeWorkProjectsSchema,
    responses: { 200: z.array(BridgeWorkProjectSchema), 401: errorBody, 404: errorBody },
  },
  workAsk: {
    method: 'POST',
    path: '/bridge/work/requests',
    body: BridgeWorkAskSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  workFinish: {
    method: 'POST',
    path: '/bridge/work/finish',
    body: BridgeWorkFinishSchema,
    responses: { 200: BridgeAccessAnswerSchema, 401: errorBody, 404: errorBody },
  },
  sessions: {
    method: 'GET',
    path: '/bridge/sessions',
    responses: { 200: z.array(BridgeSessionSchema), 401: errorBody },
  },
});
