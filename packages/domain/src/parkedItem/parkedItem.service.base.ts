// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { parkedItemRepository as repo } from './parkedItem.repository.js';
import type { ParkedItemCreate, ParkedItemUpdate, ParkedItemQuery } from '@app/shared/parkedItem/parkedItem.schemas.js';

export const parkedItemServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ParkedItemQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ParkedItemCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('parkedItem.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ParkedItemUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('parkedItem.removed', { id, actor: actor.id });
    return removed;
  },
};
