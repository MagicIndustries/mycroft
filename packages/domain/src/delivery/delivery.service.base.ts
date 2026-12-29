// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { deliveryRepository as repo } from './delivery.repository.js';
import type { DeliveryCreate, DeliveryUpdate, DeliveryQuery } from '@app/shared/delivery/delivery.schemas.js';

export const deliveryServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: DeliveryQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: DeliveryCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('delivery.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: DeliveryUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('delivery.removed', { id, actor: actor.id });
    return removed;
  },
};
