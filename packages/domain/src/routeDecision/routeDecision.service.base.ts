// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { routeDecisionRepository as repo } from './routeDecision.repository.js';
import type { RouteDecisionCreate, RouteDecisionUpdate, RouteDecisionQuery } from '@app/shared/routeDecision/routeDecision.schemas.js';

export const routeDecisionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RouteDecisionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RouteDecisionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('routeDecision.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RouteDecisionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('routeDecision.removed', { id, actor: actor.id });
    return removed;
  },
};
