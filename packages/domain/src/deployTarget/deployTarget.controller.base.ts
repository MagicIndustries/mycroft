// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { deployTargetService as service } from './deployTarget.service.js';
import type { DeployTargetCreate, DeployTargetUpdate, DeployTargetQuery } from '@app/shared/deployTarget/deployTarget.schemas.js';

export const deployTargetControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: DeployTargetQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: DeployTargetCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: DeployTargetUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
