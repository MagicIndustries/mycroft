import type { Actor } from '@hodor/core';
import type {
  ApprovalDecide,
  SessionPark,
  SessionStart,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { consoleService } from '../console/console.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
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
  end: (id: number, actor: Actor) => consoleService.end(id, actor),
  archive: (id: number, actor: Actor) => consoleService.archive(id, actor),
  timeline: (id: number, limit: number) => bridgeService.timeline(id, limit),
  send: (id: number, text: string, actor: Actor) => bridgeService.sendFromOperator(id, text, actor),
};
