// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { serviceRepository as repo } from './service.repository.js';
import type { ServiceCreate, ServiceUpdate, ServiceQuery } from '@app/shared/service/service.schemas.js';

export const serviceServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ServiceQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ServiceCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('service.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ServiceUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('service.removed', { id, actor: actor.id });
    return removed;
  },
};
