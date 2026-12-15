// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { threadRepository as repo } from './thread.repository.js';
import type { ThreadCreate, ThreadUpdate, ThreadQuery } from '@app/shared/thread/thread.schemas.js';

export const threadServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ThreadQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ThreadCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    return row;
  },
  async update(id: number, patch: ThreadUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    return removed;
  },
};
