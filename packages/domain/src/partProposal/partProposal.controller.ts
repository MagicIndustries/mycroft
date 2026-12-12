import { partProposalControllerBase as base } from './partProposal.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const partProposalController = {
  ...base,
  // -- custom workflows below --
};
