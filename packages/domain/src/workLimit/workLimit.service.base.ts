// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { workLimitRepository as repo } from './workLimit.repository.js';
import type { WorkLimitCreate, WorkLimitUpdate, WorkLimitQuery } from '@app/shared/workLimit/workLimit.schemas.js';

export const workLimitServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: WorkLimitQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: WorkLimitCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('workLimit.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: WorkLimitUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('workLimit.removed', { id, actor: actor.id });
    return removed;
  },
};
