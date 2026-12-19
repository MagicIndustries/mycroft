// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { quotaReadingService as service } from './quotaReading.service.js';
import type { QuotaReadingCreate, QuotaReadingUpdate, QuotaReadingQuery } from '@app/shared/quotaReading/quotaReading.schemas.js';

export const quotaReadingControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: QuotaReadingQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: QuotaReadingCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: QuotaReadingUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
