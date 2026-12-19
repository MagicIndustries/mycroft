// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { ownCallRepository as repo } from './ownCall.repository.js';
import type { OwnCallCreate, OwnCallUpdate, OwnCallQuery } from '@app/shared/ownCall/ownCall.schemas.js';

export const ownCallServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: OwnCallQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: OwnCallCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('ownCall.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: OwnCallUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('ownCall.removed', { id, actor: actor.id });
    return removed;
  },
};
