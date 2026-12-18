// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { mergeConflictRepository as repo } from './mergeConflict.repository.js';
import type { MergeConflictCreate, MergeConflictUpdate, MergeConflictQuery } from '@app/shared/mergeConflict/mergeConflict.schemas.js';

export const mergeConflictServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: MergeConflictQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: MergeConflictCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('mergeConflict.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: MergeConflictUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('mergeConflict.removed', { id, actor: actor.id });
    return removed;
  },
};
