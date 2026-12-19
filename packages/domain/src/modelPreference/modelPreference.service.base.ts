// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { modelPreferenceRepository as repo } from './modelPreference.repository.js';
import type { ModelPreferenceCreate, ModelPreferenceUpdate, ModelPreferenceQuery } from '@app/shared/modelPreference/modelPreference.schemas.js';

export const modelPreferenceServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ModelPreferenceQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ModelPreferenceCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('modelPreference.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ModelPreferenceUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('modelPreference.removed', { id, actor: actor.id });
    return removed;
  },
};
