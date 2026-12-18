// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { threadProjectRepository as repo } from './threadProject.repository.js';
import type { ThreadProjectCreate, ThreadProjectUpdate, ThreadProjectQuery } from '@app/shared/threadProject/threadProject.schemas.js';

export const threadProjectServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ThreadProjectQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ThreadProjectCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('threadProject.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ThreadProjectUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('threadProject.removed', { id, actor: actor.id });
    return removed;
  },
};
