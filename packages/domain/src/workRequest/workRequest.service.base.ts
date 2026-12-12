// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { workRequestRepository as repo } from './workRequest.repository.js';
import type { WorkRequestCreate, WorkRequestUpdate, WorkRequestQuery } from '@app/shared/workRequest/workRequest.schemas.js';

export const workRequestServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: WorkRequestQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: WorkRequestCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('workRequest.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: WorkRequestUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('workRequest.removed', { id, actor: actor.id });
    return removed;
  },
};
