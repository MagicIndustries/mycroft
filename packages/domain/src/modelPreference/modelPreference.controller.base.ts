// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { modelPreferenceService as service } from './modelPreference.service.js';
import type { ModelPreferenceCreate, ModelPreferenceUpdate, ModelPreferenceQuery } from '@app/shared/modelPreference/modelPreference.schemas.js';

export const modelPreferenceControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ModelPreferenceQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ModelPreferenceCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ModelPreferenceUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
