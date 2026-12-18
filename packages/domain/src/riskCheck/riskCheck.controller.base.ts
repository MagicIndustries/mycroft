// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { riskCheckService as service } from './riskCheck.service.js';
import type { RiskCheckCreate, RiskCheckUpdate, RiskCheckQuery } from '@app/shared/riskCheck/riskCheck.schemas.js';

export const riskCheckControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: RiskCheckQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: RiskCheckCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: RiskCheckUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
