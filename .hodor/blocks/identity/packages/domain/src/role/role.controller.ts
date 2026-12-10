import { roleControllerBase as base } from './role.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const roleController = {
  ...base,
  // -- custom workflows below --
};
