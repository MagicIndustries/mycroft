// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { threadNudgeRepository as repo } from './threadNudge.repository.js';
import type { ThreadNudgeCreate, ThreadNudgeUpdate, ThreadNudgeQuery } from '@app/shared/threadNudge/threadNudge.schemas.js';

export const threadNudgeServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ThreadNudgeQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ThreadNudgeCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('threadNudge.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ThreadNudgeUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('threadNudge.removed', { id, actor: actor.id });
    return removed;
  },
};
