// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { instructionPartService as service } from './instructionPart.service.js';
import type { InstructionPartCreate, InstructionPartUpdate, InstructionPartQuery } from '@app/shared/instructionPart/instructionPart.schemas.js';

export const instructionPartControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: InstructionPartQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: InstructionPartCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: InstructionPartUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
