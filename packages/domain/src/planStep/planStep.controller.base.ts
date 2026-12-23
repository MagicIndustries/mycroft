// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { planStepService as service } from './planStep.service.js';
import type { PlanStepCreate, PlanStepUpdate, PlanStepQuery } from '@app/shared/planStep/planStep.schemas.js';

export const planStepControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: PlanStepQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: PlanStepCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: PlanStepUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
