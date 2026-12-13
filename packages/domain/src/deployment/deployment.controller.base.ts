// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { deploymentService as service } from './deployment.service.js';
import type { DeploymentCreate, DeploymentUpdate, DeploymentQuery } from '@app/shared/deployment/deployment.schemas.js';

export const deploymentControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: DeploymentQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: DeploymentCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: DeploymentUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
