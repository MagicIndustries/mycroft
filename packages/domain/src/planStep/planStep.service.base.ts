// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { planStepRepository as repo } from './planStep.repository.js';
import type { PlanStepCreate, PlanStepUpdate, PlanStepQuery } from '@app/shared/planStep/planStep.schemas.js';

export const planStepServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: PlanStepQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: PlanStepCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('planStep.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: PlanStepUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('planStep.removed', { id, actor: actor.id });
    return removed;
  },
};
