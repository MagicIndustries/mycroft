// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { sessionEventRepository as repo } from './sessionEvent.repository.js';
import type { SessionEventCreate, SessionEventUpdate, SessionEventQuery } from '@app/shared/sessionEvent/sessionEvent.schemas.js';

export const sessionEventServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SessionEventQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SessionEventCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('sessionEvent.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SessionEventUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('sessionEvent.removed', { id, actor: actor.id });
    return removed;
  },
};
