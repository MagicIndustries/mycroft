// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { projectAreaRepository as repo } from './projectArea.repository.js';
import type { ProjectAreaCreate, ProjectAreaUpdate, ProjectAreaQuery } from '@app/shared/projectArea/projectArea.schemas.js';

export const projectAreaServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ProjectAreaQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ProjectAreaCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('projectArea.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ProjectAreaUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('projectArea.removed', { id, actor: actor.id });
    return removed;
  },
};
