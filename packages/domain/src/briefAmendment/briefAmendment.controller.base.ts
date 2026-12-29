// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { briefAmendmentService as service } from './briefAmendment.service.js';
import type { BriefAmendmentCreate, BriefAmendmentUpdate, BriefAmendmentQuery } from '@app/shared/briefAmendment/briefAmendment.schemas.js';

export const briefAmendmentControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: BriefAmendmentQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: BriefAmendmentCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: BriefAmendmentUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
