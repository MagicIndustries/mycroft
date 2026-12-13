// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { decisionService as service } from './decision.service.js';
import type { DecisionCreate, DecisionUpdate, DecisionQuery } from '@app/shared/decision/decision.schemas.js';

export const decisionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: DecisionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: DecisionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: DecisionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
