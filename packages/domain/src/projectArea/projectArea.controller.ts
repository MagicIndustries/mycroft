import type { Actor } from '@hodor/core';
import { projectAreasService } from '../projectLinks/projectAreas.service.js';
import { projectAreaControllerBase as base } from './projectArea.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const projectAreaController = {
  ...base,
  // -- custom workflows below --
  propose: (projectId: number, repoIds: number[] | null, actor: Actor) =>
    projectAreasService.propose(projectId, repoIds, actor),
};
