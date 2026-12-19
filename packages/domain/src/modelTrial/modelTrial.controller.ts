import type { Actor } from '@hodor/core';
import { trialsService } from '../trials/trials.service.js';
import { modelTrialControllerBase as base } from './modelTrial.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const modelTrialController = {
  ...base,
  // -- custom workflows below --
  /** Start a comparison of models at being Mycroft's own agent. */
  startTrial: (models: string[] | undefined, actor: Actor) => trialsService.start(models, actor),
  /** A comparison's results; the latest when none is named. */
  trialView: (run?: string) => trialsService.view(run),
};
