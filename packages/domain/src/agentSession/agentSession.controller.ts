import type { Actor } from '@hodor/core';
import type {
  ApprovalDecide,
  SessionPark,
  SessionStart,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { consoleService } from '../console/console.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { deploymentsService } from '../deploy/deployments.service.js';
import { proposalsService } from '../proposals/proposals.service.js';
import { workRequestsService } from '../workRequests/workRequests.service.js';
import { secretAccessService } from '../secretAccess/secretAccess.service.js';
import { agentSessionControllerBase as base } from './agentSession.controller.base.js';
import { agentSessionService as service } from './agentSession.service.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const agentSessionController = {
  ...base,
  // -- custom workflows below --
  start: (input: SessionStart, actor: Actor) => bridgeService.start(input, actor),
  live: () => service.findLive(),
  board: (actor: Actor) => consoleService.board(actor),
  seen: (id: number, actor: Actor) => consoleService.seen(id, actor),
  park: (id: number, input: SessionPark, actor: Actor) => consoleService.park(id, input, actor),
  parkedDone: (id: number, actor: Actor) => consoleService.parkedDone(id, actor),
  decide: (id: number, input: ApprovalDecide, actor: Actor) =>
    consoleService.decide(id, input, actor),
  /** Answer a session's request for a secret, and tell the session what was decided. */
  async decideAccess(id: number, input: ApprovalDecide, actor: Actor) {
    const result = await secretAccessService.decide(id, input, actor);
    if (!result || 'error' in result) return result;
    await bridgeService.sendFromOperator(result.session_id, result.told, actor);
    return { id: result.id, status: result.status };
  },
  /** Answer a held request for work in another project; the asker is told either way. */
  askWork: (input: { project_id: number; title: string; body: string }, actor: Actor) =>
    workRequestsService.askAsOperator(input, actor),
  decideWork: (id: number, input: ApprovalDecide, actor: Actor) =>
    workRequestsService.decide(id, input, actor),
  /** What a deployment would run, a deployment from the console, and the answer to a held one. */
  planDeploy: (input: { target_id: number; ref: string }) =>
    deploymentsService.plan(input.target_id, input.ref),
  askDeploy: (input: { target_id: number; ref: string }, actor: Actor) =>
    deploymentsService.askAsOperator(input, actor),
  decideDeploy: (id: number, input: ApprovalDecide, actor: Actor) =>
    deploymentsService.decide(id, input, actor),
  /** Answer a proposed change to an instruction part; a yes writes it. */
  decideProposal: (id: number, input: ApprovalDecide, actor: Actor) =>
    proposalsService.decide(id, input, actor),
  end: (id: number, actor: Actor) => consoleService.end(id, actor),
  archive: (id: number, actor: Actor) => consoleService.archive(id, actor),
  timeline: (id: number, limit: number) => bridgeService.timeline(id, limit),
  send: (id: number, text: string, actor: Actor) => bridgeService.sendFromOperator(id, text, actor),
};
