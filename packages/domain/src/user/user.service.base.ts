// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Forbidden, NotFound, type Actor } from '@hodor/core';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { events } from '#events';
import { userRepository as repo } from './user.repository.js';
import { roleRepository } from '../role/role.repository.js';
import type { UserCreate, UserUpdate, UserQuery } from '@app/shared/user/user.schemas.js';

export const userServiceBase = {
  findById: (id: number) => repo.findById(id),
  findMany: (query: UserQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: UserCreate, actor: Actor) {
    const { password, ...rest } = data;
    const passwordHash = await hashPassword(password);
    const row = await repo.create({ ...rest, passwordHash }, actor);
    await events.emit('user.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: UserUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  /**
   * Role assignment (user:assign-role) — separate from update so editing a
   * user can never escalate. Subset rule: the assigner must themselves
   * hold every capability the new role grants (superusers pass trivially,
   * since can('*') covers all keys) — an admin hands out roles up to
   * their own level, never above it.
   */
  /** The roles this user holds right now — the edit screen's starting state. */
  async rolesFor(id: number) {
    const row = await repo.findById(id);
    if (!row) throw new NotFound('user', id);
    return roleRepository.rolesForUser(id, new Date());
  },

  async assignRole(id: number, role_id: number, held: boolean, actor: Actor) {
    const row = await repo.findById(id);
    if (!row) throw new NotFound('user', id);
    const target = await roleRepository.findById(role_id);
    if (!target) throw new NotFound('role', role_id);
    // The escalation guard, unchanged: you cannot hand out permissions you do
    // not hold yourself. It now guards REVOKING too, and deliberately — a
    // lesser admin who could not grant a role must not be able to strip it
    // either, or "remove their admin, then grant it to me" is an escalation
    // with two steps instead of one.
    const grants = await roleRepository.permissionNamesFor(role_id);
    if (!grants.every((name) => actor.can(name))) throw new Forbidden();
    if (held) await roleRepository.grantRole(id, role_id, actor);
    else await roleRepository.revokeRole(id, role_id, actor);
    await events.emit('user.role-assigned', { id, actor: actor.id });
    return repo.findById(id);
  },

  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('user.removed', { id, actor: actor.id });
    return removed;
  },

  /**
   * False for unknown users as well as bad passwords — no user enumeration:
   * callers can never distinguish "no such user" from "wrong password".
   */
  async verifyPassword(id: number, password: string): Promise<boolean> {
    const row = await repo.findById(id);
    if (!row) return false;
    return verifyPassword(row.passwordHash, password);
  },
  async setPassword(id: number, password: string, actor: Actor) {
    const passwordHash = await hashPassword(password);
    return repo.update(id, { passwordHash }, actor);
  },
};
