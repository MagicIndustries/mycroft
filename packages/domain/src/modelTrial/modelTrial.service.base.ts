// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { modelTrialRepository as repo } from './modelTrial.repository.js';
import type { ModelTrialCreate, ModelTrialUpdate, ModelTrialQuery } from '@app/shared/modelTrial/modelTrial.schemas.js';

export const modelTrialServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ModelTrialQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ModelTrialCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('modelTrial.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ModelTrialUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('modelTrial.removed', { id, actor: actor.id });
    return removed;
  },
};
