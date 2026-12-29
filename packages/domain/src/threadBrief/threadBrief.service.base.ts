// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { threadBriefRepository as repo } from './threadBrief.repository.js';
import type { ThreadBriefCreate, ThreadBriefUpdate, ThreadBriefQuery } from '@app/shared/threadBrief/threadBrief.schemas.js';

export const threadBriefServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ThreadBriefQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ThreadBriefCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('threadBrief.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ThreadBriefUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('threadBrief.removed', { id, actor: actor.id });
    return removed;
  },
};
