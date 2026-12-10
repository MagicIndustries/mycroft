// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Forbidden, HodorError, NotFound, type Actor, type CapabilityGroup } from '@hodor/core';
import { events } from '#events';
import { roleRepository as repo } from './role.repository.js';
import { userRepository } from '../user/user.repository.js';
import type { RoleQuery } from '@app/shared/role/role.schemas.js';

/**
 * Role administration is SUPERUSER-ONLY (spec: .scratch/capabilities):
 * `actor.can('*')` is precisely the superuser test — `can` only returns
 * true for '*' when it is held. Enforced HERE, not just at the router, so
 * no grantable capability can ever unlock role editing. Admins holding
 * 'user:assign-role' attach existing roles to users (user service); they
 * never modify roles.
 */
function assertSuperuser(actor: Actor): void {
  if (!actor.can('*')) throw new Forbidden();
}

/** Superuser roles ('*' holders) come from seeding, never from the API. */
function assertGrantable(capabilities: string[]): void {
  if (capabilities.includes('*')) {
    throw new HodorError(
      422,
      'wildcard_ungrantable',
      "the wildcard '*' cannot be granted via the API",
    );
  }
}

export const roleServiceBase = {
  async list() {
    const rows = await repo.findManyWithPermissions();
    return rows.map(({ permissions, ...row }) => ({ ...row, capabilities: permissions }));
  },

  /** Paged/sorted/searched roles — what the admin list screen calls. */
  async findMany(query: RoleQuery) {
    const { items, total } = await repo.findMany(query);
    return {
      items: items.map(({ permissions, ...row }) => ({ ...row, capabilities: permissions })),
      total,
    };
  },

  async findById(id: number) {
    const role = await repo.findById(id);
    if (!role) return undefined;
    return { ...role, capabilities: await repo.permissionNamesFor(id) };
  },

  async create(data: { name: string; capabilities: string[] }, actor: Actor) {
    assertSuperuser(actor);
    assertGrantable(data.capabilities);
    const existing = await repo.findByName(data.name);
    if (existing) throw new HodorError(422, 'role_exists', `role '${data.name}' already exists`);
    const row = await repo.create(data.name, actor);
    await this.setCapabilities(row.id, data.capabilities, actor);
    await events.emit('role.created', { id: row.id, actor: actor.id });
    return (await this.findById(row.id))!;
  },

  async update(id: number, data: { name: string; capabilities: string[] }, actor: Actor) {
    assertSuperuser(actor);
    assertGrantable(data.capabilities);
    const role = await repo.findById(id);
    if (!role) throw new NotFound('role', id);
    const current = await repo.permissionNamesFor(id);
    if (current.includes('*')) {
      // Seeded superuser roles are immutable via the API — a superuser
      // cannot be de-fanged (or renamed into ambiguity) from the form.
      throw new HodorError(
        422,
        'superuser_role_immutable',
        'superuser roles are managed by seeding, not the API',
      );
    }
    if (role.name !== data.name) {
      const clash = await repo.findByName(data.name);
      if (clash && clash.id !== id) {
        throw new HodorError(422, 'role_exists', `role '${data.name}' already exists`);
      }
      await repo.rename(id, data.name, actor);
    }
    await this.setCapabilities(id, data.capabilities, actor);
    await events.emit('role.updated', { id, actor: actor.id });
    return (await this.findById(id))!;
  },

  async remove(id: number, actor: Actor) {
    assertSuperuser(actor);
    const role = await repo.findById(id);
    if (!role) throw new NotFound('role', id);
    const current = await repo.permissionNamesFor(id);
    if (current.includes('*')) {
      throw new HodorError(
        422,
        'superuser_role_immutable',
        'superuser roles are managed by seeding, not the API',
      );
    }
    const holders = await repo.holderCount(id, new Date());
    if (holders > 0) {
      throw new HodorError(
        422,
        'role_in_use',
        `${holders} user(s) hold this role — reassign them first`,
      );
    }
    await repo.removeRole(id);
    await events.emit('role.removed', { id, actor: actor.id });
  },

  /** Diff-and-apply the grant set (internal; callers hold the superuser check). */
  async setCapabilities(role_id: number, names: string[], actor: Actor) {
    const current = new Set(await repo.permissionNamesFor(role_id));
    const wanted = new Set(names);
    for (const name of wanted) {
      if (!current.has(name)) {
        const permission_id = await repo.findOrCreatePermission(name, actor);
        await repo.grant(role_id, permission_id, actor);
      }
    }
    for (const name of current) {
      if (!wanted.has(name)) {
        const permission = await repo.findPermissionByName(name);
        if (permission) await repo.revoke(role_id, permission.id);
      }
    }
  },

  /**
   * Boot-time upsert of every declared capability into the permission
   * table (idempotent; the capability-sync consumer calls this with the
   * system actor). Undeclared rows are left alone — they may be
   * app-specific keys mid-migration.
   */
  async syncDeclaredCapabilities(groups: readonly CapabilityGroup[], actor: Actor) {
    for (const group of groups) {
      for (const action of Object.keys(group.actions)) {
        await repo.findOrCreatePermission(`${group.id}:${action}`, actor);
      }
    }
  },

  /**
   * Declared capabilities nobody holds, split from the ones reserved on
   * purpose.
   *
   * This is the reporting half of capability gating, and it is not garnish:
   * once the nav filters by capability, an ungranted model stops being
   * visibly broken and becomes silently ABSENT — indistinguishable, to the
   * author, from a generation that failed. Hiding the link raises the bar on
   * reporting the gap somewhere else.
   *
   * `hodor check` and `hodor sync` cannot do this job: they are static — file
   * grammar and import graph, no database — and grants are rows.
   */
  async unheldCapabilities(
    reserved: readonly string[],
  ): Promise<{ unheld: string[]; reserved: string[] }> {
    const held = new Set(reserved);
    const byNoRole = await repo.permissionNamesHeldByNoRole();
    return {
      unheld: byNoRole.filter((name) => !held.has(name)),
      reserved: byNoRole.filter((name) => held.has(name)),
    };
  },

  /**
   * Apply the app's declared grants (packages/shared/src/capabilityGrants.ts),
   * each (role, capability) pair exactly ONCE ever.
   *
   * Upserting the permission keys — what syncDeclaredCapabilities above does —
   * makes them grantable, and stops there. Nothing is ever HELD by a role, so
   * a newly generated model is 403 for everyone but a '*' holder, which is
   * the incident this whole effort came from.
   *
   * Once-per-pair is what buys the two properties that matter, and they pull
   * in opposite directions:
   *
   *   - a line added to the grants file months later applies on the next boot;
   *   - a revoke made in the role admin sticks, and no deploy undoes it.
   *
   * A declared role that does not exist is created holding exactly these
   * keys. That widens nobody's authority — a role grants nothing until a user
   * is assigned to it — and it makes a fresh clone reproducible: seed the
   * admin, boot, and the declared roles are there to assign. Under
   * apply-once, deleting such a role later does not resurrect it.
   *
   * Returns what it did, so the caller can say so: this is a rare and
   * consequential event, not per-boot noise.
   */
  async applyDeclaredGrants(
    grants: Record<string, readonly string[]>,
    actor: Actor,
  ): Promise<{ granted: string[]; rolesCreated: string[] }> {
    const applied = await repo.appliedGrants();
    const granted: string[] = [];
    const rolesCreated: string[] = [];

    for (const [roleName, capabilities] of Object.entries(grants)) {
      const pending = capabilities.filter((cap) => !applied.has(`${roleName}\u0000${cap}`));
      if (pending.length === 0) continue;

      // Resolved lazily, and only once there is something to do: a grants
      // file whose every pair is already applied must not create a role that
      // someone has since deleted.
      let role = await repo.findByName(roleName);
      if (!role) {
        role = await repo.create(roleName, actor);
        rolesCreated.push(roleName);
      }

      for (const cap of pending) {
        const permission_id = await repo.findOrCreatePermission(cap, actor);
        await repo.grant(role.id, permission_id, actor);
        await repo.markGrantApplied(roleName, cap, actor);
        granted.push(`${roleName} -> ${cap}`);
      }
    }

    return { granted, rolesCreated };
  },
};
