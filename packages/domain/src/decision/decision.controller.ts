import type { Actor } from '@hodor/core';
import { decisionsService } from '../decisions/decisions.service.js';
import { decisionControllerBase as base } from './decision.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const decisionController = {
  ...base,
  // -- custom workflows below --
  /** Every decision, newest first, as the register shows them. */
  views: () => decisionsService.views(),
  /** Collect what a project's repos already have written down. Null when there is no such project. */
  collect: (projectId: number, actor: Actor) => decisionsService.collect(projectId, actor),
};
