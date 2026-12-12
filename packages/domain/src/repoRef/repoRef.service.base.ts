// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { repoRefRepository as repo } from './repoRef.repository.js';
import type { RepoRefCreate, RepoRefUpdate, RepoRefQuery } from '@app/shared/repoRef/repoRef.schemas.js';

export const repoRefServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RepoRefQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RepoRefCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('repoRef.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RepoRefUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('repoRef.removed', { id, actor: actor.id });
    return removed;
  },
};
