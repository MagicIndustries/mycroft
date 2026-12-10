// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { role, type RoleRow } from './role.table.js';
import { permission } from './permission.table.js';
import { roleAssignment } from './role-assignment.table.js';
import { rolePermission } from './role-permission.table.js';
import { capabilityGrant } from './capability-grant.table.js';
import type { RoleQuery } from '@app/shared/role/role.schemas.js';

// DELIBERATE GRAMMAR EXCEPTION — this is the permission aggregate root over
// three tables (role, permission, rolePermission), NOT a generated lean-12
// repository. It intentionally does not expose findOne(where) or
// create(data, actor): its contract is findById / findManyWithPermissions /
// findMany(query) / findPermissionByName / permissionNamesFor / findByName
// (reads) and create(name, actor) / findOrCreatePermission / grant / revoke
// (writes).
// The lean-12 write surface is avoided on purpose — generic update/remove/
// removeMany would bypass the rolePermission join integrity this aggregate
// guards, and create(data) adds nothing over create(name) (a role at
// creation IS a name). Callers use findByName + create(name, actor); see the
// identity block README's Decisions entry. Do not "normalize" this to the
// generated grammar.
export const roleRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RoleRow | undefined> {
    const rows = await db.select().from(role).where(eq(role.id, id)).limit(1);
    return rows[0];
  },
  /** Every role with its permission names — the admin list. */
  async findManyWithPermissions(): Promise<Array<RoleRow & { permissions: string[] }>> {
    const roles = await db.select().from(role);
    const grants = await db
      .select({ role_id: rolePermission.role_id, name: permission.name })
      .from(rolePermission)
      .innerJoin(permission, eq(rolePermission.permission_id, permission.id));
    return roles.map((row) => ({
      ...row,
      permissions: grants.filter((g) => g.role_id === row.id).map((g) => g.name),
    }));
  },
  /**
   * Paged/sorted/searched roles with their permission names — the query
   * surface every other generated list gets (identity-list-surfaces/01).
   * Roles have no soft delete, so there is no `withDeleted`.
   */
  async findMany(
    query: RoleQuery,
  ): Promise<{ items: Array<RoleRow & { permissions: string[] }>; total: number }> {
    const order = query.sortDir === 'asc' ? asc(role[query.sortBy]) : desc(role[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match ? sql`lower(${role.name}) like ${match}` : undefined;
    const rows = await db
      .select()
      .from(role)
      .where(search)
      .orderBy(order)
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(role).where(search);
    const ids = rows.map((row) => row.id);
    const grants =
      ids.length > 0
        ? await db
            .select({ role_id: rolePermission.role_id, name: permission.name })
            .from(rolePermission)
            .innerJoin(permission, eq(rolePermission.permission_id, permission.id))
            .where(inArray(rolePermission.role_id, ids))
        : [];
    const items = rows.map((row) => ({
      ...row,
      permissions: grants.filter((g) => g.role_id === row.id).map((g) => g.name),
    }));
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async findPermissionByName(name: string): Promise<{ id: number; name: string } | undefined> {
    const rows = await db
      .select({ id: permission.id, name: permission.name })
      .from(permission)
      .where(eq(permission.name, name))
      .limit(1);
    return rows[0];
  },
  /**
   * The permission names a USER holds right now — what actor.can() closes
   * over, and the one query an auth decision depends on.
   *
   * The union across every assignment open at `at`. Grants are positive
   * only, so a union is the whole rule: two roles cannot disagree, because
   * neither can deny anything. That is what makes holding several safe.
   *
   * The window is `valid_from <= at < valid_to`. Both boundaries are
   * deliberate and both are tested: inclusive at the start, so a grant made
   * "now" is live immediately rather than a tick later; exclusive at the
   * end, so revoking with `valid_to = now` takes effect at once rather than
   * leaving a moment where a revoked role still answers yes.
   *
   * `at` is a parameter rather than `now()` in SQL so the boundary is
   * testable without sleeping, and so an audit question — what could this
   * person do last March — runs through the same code path that authorises
   * them today. Two paths would eventually disagree, and the one that
   * disagreed silently would be the authorisation one.
   */
  async permissionNamesForUser(user_id: number, at: Date): Promise<string[]> {
    const rows = await db
      .selectDistinct({ name: permission.name })
      .from(roleAssignment)
      .innerJoin(rolePermission, eq(rolePermission.role_id, roleAssignment.role_id))
      .innerJoin(permission, eq(permission.id, rolePermission.permission_id))
      .where(
        and(
          eq(roleAssignment.user_id, user_id),
          lte(roleAssignment.validFrom, at),
          or(isNull(roleAssignment.validTo), gt(roleAssignment.validTo, at)),
        ),
      );
    return rows.map((row) => row.name);
  },

  /**
   * How many people hold this role right now — the guard before deleting it.
   *
   * Open assignments only: a closed one is history, and refusing to delete a
   * role because someone held it last year would make the table impossible
   * to tidy. The foreign key is RESTRICT, so a closed assignment still
   * blocks the delete at the database — this check exists to say so in a
   * sentence rather than as a constraint violation.
   */
  async holderCount(role_id: number, at: Date): Promise<number> {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(roleAssignment)
      .where(
        and(
          eq(roleAssignment.role_id, role_id),
          lte(roleAssignment.validFrom, at),
          or(isNull(roleAssignment.validTo), gt(roleAssignment.validTo, at)),
        ),
      );
    return rows[0]?.count ?? 0;
  },

  /** Every role a user holds at `at`, for the admin screens. */
  async rolesForUser(user_id: number, at: Date): Promise<RoleRow[]> {
    return db
      .select(getTableColumns(role))
      .from(roleAssignment)
      .innerJoin(role, eq(role.id, roleAssignment.role_id))
      .where(
        and(
          eq(roleAssignment.user_id, user_id),
          lte(roleAssignment.validFrom, at),
          or(isNull(roleAssignment.validTo), gt(roleAssignment.validTo, at)),
        ),
      )
      .orderBy(role.name);
  },

  /** The permission names a role grants. */
  async permissionNamesFor(role_id: number): Promise<string[]> {
    const rows = await db
      .select({ name: permission.name })
      .from(rolePermission)
      .innerJoin(permission, eq(rolePermission.permission_id, permission.id))
      .where(eq(rolePermission.role_id, role_id));
    return rows.map((row) => row.name);
  },
  /**
   * Give someone a role, from `at`.
   *
   * Idempotent by the partial unique index: granting a role the user already
   * holds open does nothing rather than opening a second range, because two
   * open ranges for one pair are not two facts — they are one fact recorded
   * twice, and whichever gets closed first would leave the other granting
   * access nobody meant to keep.
   */
  async grantRole(user_id: number, role_id: number, actor: Actor, at = new Date()): Promise<void> {
    assertActor(actor);
    await db
      .insert(roleAssignment)
      .values({
        user_id,
        role_id,
        validFrom: at,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .onConflictDoNothing();
  },

  /**
   * Close an open assignment. NEVER a delete: the row is the evidence that
   * the grant existed, and "who could do this in March" needs it.
   *
   * Closing at `at` takes effect immediately — the window is exclusive at the
   * end — so a revoke is live the moment it lands rather than at the next
   * tick.
   */
  async revokeRole(user_id: number, role_id: number, actor: Actor, at = new Date()): Promise<void> {
    assertActor(actor);
    await db
      .update(roleAssignment)
      .set({ validTo: at, updatedBy: actor.id })
      .where(
        and(
          eq(roleAssignment.user_id, user_id),
          eq(roleAssignment.role_id, role_id),
          isNull(roleAssignment.validTo),
        ),
      );
  },

  async findByName(name: string): Promise<RoleRow | undefined> {
    const rows = await db.select().from(role).where(eq(role.name, name)).limit(1);
    return rows[0];
  },

  // The role aggregate owns permission and rolePermission writes; audit
  // stamped here as everywhere (THE ONLY WRITE PATH for these tables).
  async create(name: string, actor: Actor): Promise<RoleRow> {
    assertActor(actor);
    const result = await db.insert(role).values({ name, auditUser_id: actor.id }).returning();
    return (await this.findById(result[0]!.id))!;
  },
  async findOrCreatePermission(name: string, actor: Actor): Promise<number> {
    assertActor(actor);
    const existing = await db.select().from(permission).where(eq(permission.name, name)).limit(1);
    if (existing[0]) return existing[0].id;
    const result = await db.insert(permission).values({ name, auditUser_id: actor.id }).returning();
    return result[0]!.id;
  },
  async grant(role_id: number, permission_id: number, actor: Actor): Promise<void> {
    assertActor(actor);
    const existing = await db
      .select()
      .from(rolePermission)
      .where(
        and(eq(rolePermission.role_id, role_id), eq(rolePermission.permission_id, permission_id)),
      )
      .limit(1);
    if (existing[0]) return;
    await db.insert(rolePermission).values({ role_id, permission_id, auditUser_id: actor.id });
  },
  async rename(id: number, name: string, actor: Actor): Promise<void> {
    assertActor(actor);
    await db.update(role).set({ name, auditUser_id: actor.id }).where(eq(role.id, id));
  },
  /**
   * One statement, on purpose. The role's grants go with it by the
   * role_permission CASCADE, so there is nothing to clear first — and
   * clearing them first was worse than redundant: with no transaction
   * around the pair, a role delete the database REFUSED (a closed
   * assignment, an invite — anything RESTRICT that still names it) left the
   * role standing with every one of its grants gone.
   *
   * The refusal is the schema answering correctly, so it goes up as a 409
   * naming the table that still points here, not a 500.
   */
  async removeRole(id: number): Promise<void> {
    try {
      await db.delete(role).where(eq(role.id, id));
    } catch (error) {
      throw referentialConflict(error, 'role', id) ?? error;
    }
  },
  /**
   * Declared (role, capability) pairs already applied at boot — see
   * capability-grant.table.ts for why this is tracked rather than inferred.
   * Read once per boot and compared in memory: the set is one row per
   * declared pair, which is small and bounded by the grants file.
   */
  async appliedGrants(): Promise<Set<string>> {
    const rows = await db
      .select({ role_name: capabilityGrant.role_name, capability: capabilityGrant.capability })
      .from(capabilityGrant);
    return new Set(rows.map((row) => `${row.role_name}\u0000${row.capability}`));
  },
  async markGrantApplied(role_name: string, capability: string, actor: Actor): Promise<void> {
    assertActor(actor);
    await db
      .insert(capabilityGrant)
      .values({ role_name, capability, auditUser_id: actor.id })
      .onConflictDoNothing();
  },
  /** Permission names with no rolePermission row — held by nobody. */
  async permissionNamesHeldByNoRole(): Promise<string[]> {
    const rows = await db
      .select({ name: permission.name, role_id: rolePermission.role_id })
      .from(permission)
      .leftJoin(rolePermission, eq(rolePermission.permission_id, permission.id));
    const held = new Set(rows.filter((row) => row.role_id !== null).map((row) => row.name));
    return [...new Set(rows.map((row) => row.name))].filter((name) => !held.has(name)).sort();
  },
  async revoke(role_id: number, permission_id: number): Promise<void> {
    await db
      .delete(rolePermission)
      .where(
        and(eq(rolePermission.role_id, role_id), eq(rolePermission.permission_id, permission_id)),
      );
  },
};
