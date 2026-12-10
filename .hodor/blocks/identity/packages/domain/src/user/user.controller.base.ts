// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { userService as service } from './user.service.js';
import type { UserCreate, UserUpdate, UserQuery } from '@app/shared/user/user.schemas.js';

export const userControllerBase = {
  findById: (id: number) => service.findById(id),
  findMany: (query: UserQuery) => service.findMany(query),
  count: () => service.count(),
  create: (data: UserCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: UserUpdate, actor: Actor) => service.update(id, patch, actor),
  rolesFor: (id: number) => service.rolesFor(id),
  assignRole: (id: number, role_id: number, held: boolean, actor: Actor) =>
    service.assignRole(id, role_id, held, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
