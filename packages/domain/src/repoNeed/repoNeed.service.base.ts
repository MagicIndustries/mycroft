// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { repoNeedRepository as repo } from './repoNeed.repository.js';
import type { RepoNeedCreate, RepoNeedUpdate, RepoNeedQuery } from '@app/shared/repoNeed/repoNeed.schemas.js';

export const repoNeedServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RepoNeedQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RepoNeedCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('repoNeed.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RepoNeedUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('repoNeed.removed', { id, actor: actor.id });
    return removed;
  },
};
