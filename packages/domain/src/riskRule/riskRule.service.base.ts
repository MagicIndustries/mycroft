// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { riskRuleRepository as repo } from './riskRule.repository.js';
import type { RiskRuleCreate, RiskRuleUpdate, RiskRuleQuery } from '@app/shared/riskRule/riskRule.schemas.js';

export const riskRuleServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: RiskRuleQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: RiskRuleCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('riskRule.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: RiskRuleUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('riskRule.removed', { id, actor: actor.id });
    return removed;
  },
};
