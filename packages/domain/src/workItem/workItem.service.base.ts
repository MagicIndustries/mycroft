// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { workItemRepository as repo } from './workItem.repository.js';
import type { WorkItemCreate, WorkItemUpdate, WorkItemQuery } from '@app/shared/workItem/workItem.schemas.js';

export const workItemServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: WorkItemQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: WorkItemCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('workItem.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: WorkItemUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('workItem.removed', { id, actor: actor.id });
    return removed;
  },
};
