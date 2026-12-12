// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { instructionPartVersionService as service } from './instructionPartVersion.service.js';
import type { InstructionPartVersionCreate, InstructionPartVersionUpdate, InstructionPartVersionQuery } from '@app/shared/instructionPartVersion/instructionPartVersion.schemas.js';

export const instructionPartVersionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: InstructionPartVersionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: InstructionPartVersionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: InstructionPartVersionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
