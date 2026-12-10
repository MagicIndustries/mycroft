// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { approvalRepository as repo } from './approval.repository.js';
import type { ApprovalCreate, ApprovalUpdate, ApprovalQuery } from '@app/shared/approval/approval.schemas.js';

export const approvalServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ApprovalQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ApprovalCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('approval.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ApprovalUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('approval.removed', { id, actor: actor.id });
    return removed;
  },
};
