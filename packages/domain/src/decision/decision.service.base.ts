// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { decisionRepository as repo } from './decision.repository.js';
import type { DecisionCreate, DecisionUpdate, DecisionQuery } from '@app/shared/decision/decision.schemas.js';

export const decisionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: DecisionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: DecisionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('decision.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: DecisionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('decision.removed', { id, actor: actor.id });
    return removed;
  },
};
