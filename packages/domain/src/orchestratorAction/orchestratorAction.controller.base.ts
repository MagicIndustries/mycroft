// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { orchestratorActionService as service } from './orchestratorAction.service.js';
import type { OrchestratorActionCreate, OrchestratorActionUpdate, OrchestratorActionQuery } from '@app/shared/orchestratorAction/orchestratorAction.schemas.js';

export const orchestratorActionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: OrchestratorActionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: OrchestratorActionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: OrchestratorActionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
