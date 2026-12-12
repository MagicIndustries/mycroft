// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { approvalService as service } from './approval.service.js';
import type { ApprovalCreate, ApprovalUpdate, ApprovalQuery } from '@app/shared/approval/approval.schemas.js';

export const approvalControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ApprovalQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ApprovalCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ApprovalUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
