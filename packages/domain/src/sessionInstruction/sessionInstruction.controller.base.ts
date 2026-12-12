// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { sessionInstructionService as service } from './sessionInstruction.service.js';
import type { SessionInstructionCreate, SessionInstructionUpdate, SessionInstructionQuery } from '@app/shared/sessionInstruction/sessionInstruction.schemas.js';

export const sessionInstructionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: SessionInstructionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: SessionInstructionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: SessionInstructionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
