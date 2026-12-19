// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { nodeLoadRepository as repo } from './nodeLoad.repository.js';
import type { NodeLoadCreate, NodeLoadUpdate, NodeLoadQuery } from '@app/shared/nodeLoad/nodeLoad.schemas.js';

export const nodeLoadServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: NodeLoadQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: NodeLoadCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('nodeLoad.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: NodeLoadUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('nodeLoad.removed', { id, actor: actor.id });
    return removed;
  },
};
