// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { roleService as service } from './role.service.js';
import type { RoleQuery } from '@app/shared/role/role.schemas.js';

export const roleControllerBase = {
  list: () => service.list(),
  findMany: (query: RoleQuery) => service.findMany(query),
  findById: (id: number) => service.findById(id),
  create: (data: { name: string; capabilities: string[] }, actor: Actor) =>
    service.create(data, actor),
  update: (id: number, data: { name: string; capabilities: string[] }, actor: Actor) =>
    service.update(id, data, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
  unheldCapabilities: (reserved: readonly string[]) => service.unheldCapabilities(reserved),
};
