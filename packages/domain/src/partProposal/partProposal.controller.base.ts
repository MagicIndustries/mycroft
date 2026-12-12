// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { partProposalService as service } from './partProposal.service.js';
import type { PartProposalCreate, PartProposalUpdate, PartProposalQuery } from '@app/shared/partProposal/partProposal.schemas.js';

export const partProposalControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: PartProposalQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: PartProposalCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: PartProposalUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
