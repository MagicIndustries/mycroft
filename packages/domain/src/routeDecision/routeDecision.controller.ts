import type { Actor } from '@hodor/core';
import type { RouteRequest } from '@app/shared/routeDecision/routeDecision.schemas.js';
import { routingService } from '../routing/routing.service.js';
import { routeDecisionControllerBase as base } from './routeDecision.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const routeDecisionController = {
  ...base,
  // -- custom workflows below --
  suggest: (input: RouteRequest, actor: Actor) => routingService.suggest(input, actor),
};
