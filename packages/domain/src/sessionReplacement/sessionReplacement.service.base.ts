// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { sessionReplacementRepository as repo } from './sessionReplacement.repository.js';
import type { SessionReplacementCreate, SessionReplacementUpdate, SessionReplacementQuery } from '@app/shared/sessionReplacement/sessionReplacement.schemas.js';

export const sessionReplacementServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SessionReplacementQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SessionReplacementCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('sessionReplacement.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SessionReplacementUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('sessionReplacement.removed', { id, actor: actor.id });
    return removed;
  },
};
