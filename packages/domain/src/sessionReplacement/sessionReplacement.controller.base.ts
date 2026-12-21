// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { sessionReplacementService as service } from './sessionReplacement.service.js';
import type { SessionReplacementCreate, SessionReplacementUpdate, SessionReplacementQuery } from '@app/shared/sessionReplacement/sessionReplacement.schemas.js';

export const sessionReplacementControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: SessionReplacementQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: SessionReplacementCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: SessionReplacementUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
