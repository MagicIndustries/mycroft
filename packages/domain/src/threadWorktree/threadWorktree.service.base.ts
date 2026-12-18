// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { threadWorktreeRepository as repo } from './threadWorktree.repository.js';
import type { ThreadWorktreeCreate, ThreadWorktreeUpdate, ThreadWorktreeQuery } from '@app/shared/threadWorktree/threadWorktree.schemas.js';

export const threadWorktreeServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ThreadWorktreeQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ThreadWorktreeCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('threadWorktree.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ThreadWorktreeUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('threadWorktree.removed', { id, actor: actor.id });
    return removed;
  },
};
