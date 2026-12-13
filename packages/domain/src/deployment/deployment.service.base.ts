// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { deploymentRepository as repo } from './deployment.repository.js';
import type { DeploymentCreate, DeploymentUpdate, DeploymentQuery } from '@app/shared/deployment/deployment.schemas.js';

export const deploymentServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: DeploymentQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: DeploymentCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('deployment.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: DeploymentUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('deployment.removed', { id, actor: actor.id });
    return removed;
  },
};
