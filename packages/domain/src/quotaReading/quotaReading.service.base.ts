// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { quotaReadingRepository as repo } from './quotaReading.repository.js';
import type { QuotaReadingCreate, QuotaReadingUpdate, QuotaReadingQuery } from '@app/shared/quotaReading/quotaReading.schemas.js';

export const quotaReadingServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: QuotaReadingQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: QuotaReadingCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('quotaReading.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: QuotaReadingUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('quotaReading.removed', { id, actor: actor.id });
    return removed;
  },
};
