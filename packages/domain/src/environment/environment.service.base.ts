// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { environmentRepository as repo } from './environment.repository.js';
import type { EnvironmentCreate, EnvironmentUpdate, EnvironmentQuery } from '@app/shared/environment/environment.schemas.js';

export const environmentServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: EnvironmentQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: EnvironmentCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('environment.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: EnvironmentUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('environment.removed', { id, actor: actor.id });
    return removed;
  },
};
