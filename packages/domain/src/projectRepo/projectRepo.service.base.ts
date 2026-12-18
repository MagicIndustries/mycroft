// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { projectRepoRepository as repo } from './projectRepo.repository.js';
import type { ProjectRepoCreate, ProjectRepoUpdate, ProjectRepoQuery } from '@app/shared/projectRepo/projectRepo.schemas.js';

export const projectRepoServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ProjectRepoQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ProjectRepoCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('projectRepo.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ProjectRepoUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('projectRepo.removed', { id, actor: actor.id });
    return removed;
  },
};
