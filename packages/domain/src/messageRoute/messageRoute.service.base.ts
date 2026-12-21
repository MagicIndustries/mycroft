// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { messageRouteRepository as repo } from './messageRoute.repository.js';
import type { MessageRouteCreate, MessageRouteUpdate, MessageRouteQuery } from '@app/shared/messageRoute/messageRoute.schemas.js';

export const messageRouteServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: MessageRouteQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: MessageRouteCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('messageRoute.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: MessageRouteUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('messageRoute.removed', { id, actor: actor.id });
    return removed;
  },
};
