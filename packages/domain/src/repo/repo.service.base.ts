// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { repoRepository as repo } from './repo.repository.js';
import type { RepoCreate, RepoUpdate, RepoQuery } from '@app/shared/repo/repo.schemas.js';

export const repoServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RepoQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RepoCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('repo.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RepoUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('repo.removed', { id, actor: actor.id });
    return removed;
  },
};
