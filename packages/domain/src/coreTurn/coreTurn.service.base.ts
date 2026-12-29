// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { coreTurnRepository as repo } from './coreTurn.repository.js';
import type { CoreTurnCreate, CoreTurnUpdate, CoreTurnQuery } from '@app/shared/coreTurn/coreTurn.schemas.js';

export const coreTurnServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: CoreTurnQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: CoreTurnCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('coreTurn.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: CoreTurnUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('coreTurn.removed', { id, actor: actor.id });
    return removed;
  },
};
