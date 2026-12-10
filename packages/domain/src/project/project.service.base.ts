// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { projectRepository as repo } from './project.repository.js';
import type { ProjectCreate, ProjectUpdate, ProjectQuery } from '@app/shared/project/project.schemas.js';

export const projectServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ProjectQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ProjectCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('project.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ProjectUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('project.removed', { id, actor: actor.id });
    return removed;
  },
};
