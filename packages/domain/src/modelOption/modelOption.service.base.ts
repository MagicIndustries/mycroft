// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { modelOptionRepository as repo } from './modelOption.repository.js';
import type { ModelOptionCreate, ModelOptionUpdate, ModelOptionQuery } from '@app/shared/modelOption/modelOption.schemas.js';

export const modelOptionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ModelOptionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ModelOptionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('modelOption.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ModelOptionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('modelOption.removed', { id, actor: actor.id });
    return removed;
  },
};
