// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { connectionRepository as repo } from './connection.repository.js';
import type { ConnectionCreate, ConnectionUpdate, ConnectionQuery } from '@app/shared/connection/connection.schemas.js';

export const connectionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ConnectionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ConnectionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('connection.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ConnectionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('connection.removed', { id, actor: actor.id });
    return removed;
  },
};
