import { threadNudgeControllerBase as base } from './threadNudge.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const threadNudgeController = {
  ...base,
  // -- custom workflows below --
};
