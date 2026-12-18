// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { riskCheckRepository as repo } from './riskCheck.repository.js';
import type { RiskCheckCreate, RiskCheckUpdate, RiskCheckQuery } from '@app/shared/riskCheck/riskCheck.schemas.js';

export const riskCheckServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RiskCheckQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RiskCheckCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('riskCheck.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RiskCheckUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('riskCheck.removed', { id, actor: actor.id });
    return removed;
  },
};
