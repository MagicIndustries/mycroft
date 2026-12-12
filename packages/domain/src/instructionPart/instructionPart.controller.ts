import type { Actor } from '@hodor/core';
import type {
  InstructionPartCreate,
  InstructionPartUpdate,
} from '@app/shared/instructionPart/instructionPart.schemas.js';
import { instructionPartService as service } from './instructionPart.service.js';
import { instructionPartControllerBase as base } from './instructionPart.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const instructionPartController = {
  ...base,
  // -- custom workflows below --
  create: (data: InstructionPartCreate, actor: Actor) => service.add(data, actor),
  update: (id: number, patch: InstructionPartUpdate & { note?: string | null }, actor: Actor) =>
    service.revise(id, patch, actor),
  retire: (id: number, actor: Actor) => service.retire(id, actor),
};
