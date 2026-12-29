// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { planRepository as repo } from './plan.repository.js';
import type { PlanCreate, PlanUpdate, PlanQuery } from '@app/shared/plan/plan.schemas.js';

export const planServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: PlanQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: PlanCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('plan.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: PlanUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('plan.removed', { id, actor: actor.id });
    return removed;
  },
};
