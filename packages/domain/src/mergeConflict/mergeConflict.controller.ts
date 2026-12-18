import { conflictsService } from '../threads/conflicts.service.js';
import { mergeConflictControllerBase as base } from './mergeConflict.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const mergeConflictController = {
  ...base,
  // -- custom workflows below --
  /** Every conflict on record, newest first, as the console shows them. */
  views: () => conflictsService.views(),
};
