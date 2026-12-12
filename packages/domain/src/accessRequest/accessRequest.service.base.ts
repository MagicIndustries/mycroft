// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { accessRequestRepository as repo } from './accessRequest.repository.js';
import type { AccessRequestCreate, AccessRequestUpdate, AccessRequestQuery } from '@app/shared/accessRequest/accessRequest.schemas.js';

export const accessRequestServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: AccessRequestQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: AccessRequestCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('accessRequest.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: AccessRequestUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('accessRequest.removed', { id, actor: actor.id });
    return removed;
  },
};
