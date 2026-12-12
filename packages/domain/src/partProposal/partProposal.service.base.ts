// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { partProposalRepository as repo } from './partProposal.repository.js';
import type { PartProposalCreate, PartProposalUpdate, PartProposalQuery } from '@app/shared/partProposal/partProposal.schemas.js';

export const partProposalServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: PartProposalQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: PartProposalCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('partProposal.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: PartProposalUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('partProposal.removed', { id, actor: actor.id });
    return removed;
  },
};
