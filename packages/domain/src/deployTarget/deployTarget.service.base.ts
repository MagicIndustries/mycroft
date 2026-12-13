// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { deployTargetRepository as repo } from './deployTarget.repository.js';
import type { DeployTargetCreate, DeployTargetUpdate, DeployTargetQuery } from '@app/shared/deployTarget/deployTarget.schemas.js';

export const deployTargetServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: DeployTargetQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: DeployTargetCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('deployTarget.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: DeployTargetUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('deployTarget.removed', { id, actor: actor.id });
    return removed;
  },
};
