// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { projectFolderRepository as repo } from './projectFolder.repository.js';
import type { ProjectFolderCreate, ProjectFolderUpdate, ProjectFolderQuery } from '@app/shared/projectFolder/projectFolder.schemas.js';

export const projectFolderServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ProjectFolderQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ProjectFolderCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('projectFolder.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ProjectFolderUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('projectFolder.removed', { id, actor: actor.id });
    return removed;
  },
};
