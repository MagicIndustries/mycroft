// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { briefAmendmentRepository as repo } from './briefAmendment.repository.js';
import type { BriefAmendmentCreate, BriefAmendmentUpdate, BriefAmendmentQuery } from '@app/shared/briefAmendment/briefAmendment.schemas.js';

export const briefAmendmentServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: BriefAmendmentQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: BriefAmendmentCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('briefAmendment.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: BriefAmendmentUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('briefAmendment.removed', { id, actor: actor.id });
    return removed;
  },
};
