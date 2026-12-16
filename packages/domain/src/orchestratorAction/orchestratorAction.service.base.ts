// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { orchestratorActionRepository as repo } from './orchestratorAction.repository.js';
import type { OrchestratorActionCreate, OrchestratorActionUpdate, OrchestratorActionQuery } from '@app/shared/orchestratorAction/orchestratorAction.schemas.js';

export const orchestratorActionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: OrchestratorActionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: OrchestratorActionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('orchestratorAction.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: OrchestratorActionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('orchestratorAction.removed', { id, actor: actor.id });
    return removed;
  },
};
