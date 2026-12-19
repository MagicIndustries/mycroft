// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { modelTrialService as service } from './modelTrial.service.js';
import type { ModelTrialCreate, ModelTrialUpdate, ModelTrialQuery } from '@app/shared/modelTrial/modelTrial.schemas.js';

export const modelTrialControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ModelTrialQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ModelTrialCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ModelTrialUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
