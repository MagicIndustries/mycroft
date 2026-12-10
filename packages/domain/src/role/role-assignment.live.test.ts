import { describe, it, expect, afterEach } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { user } from '../user/user.table.js';
import { role } from './role.table.js';
import { permission } from './permission.table.js';
import { rolePermission } from './role-permission.table.js';
import { roleAssignment } from './role-assignment.table.js';
import { roleRepository } from './role.repository.js';

/**
 * The validity window, against a real database.
 *
 * This is the query an authorisation decision depends on, and its boundaries
 * are the kind of thing that is obviously right until it is off by one: a
 * grant that is not live yet, or a revoke that still answers yes. Both are
 * security bugs and neither is a typecheck failure, so they are tested here
 * rather than reasoned about.
 *
 *   DATABASE_URL=postgres://<user>@localhost:5432/<db> \
 *     pnpm vitest run packages/domain/src/role/role-assignment.live.test.ts
 */
const live = Boolean(process.env['DATABASE_URL']);

const tag = `ra_${Date.now()}`;
const actor = { id: 1, can: () => true };
const made = { users: [] as number[], roles: [] as number[], permissions: [] as number[] };

async function seedRole(name: string, capability: string): Promise<number> {
  const [r] = await db
    .insert(role)
    .values({ name: `${tag}_${name}`, auditUser_id: 1 })
    .returning({ id: role.id });
  const [p] = await db
    .insert(permission)
    .values({ name: `${tag}:${capability}`, auditUser_id: 1 })
    .returning({ id: permission.id });
  await db.insert(rolePermission).values({ role_id: r!.id, permission_id: p!.id, auditUser_id: 1 });
  made.roles.push(r!.id);
  made.permissions.push(p!.id);
  return r!.id;
}

async function seedUser(label: string): Promise<number> {
  const [u] = await db
    .insert(user)
    .values({
      email: `${tag}-${label}@test.local`,
      passwordHash: 'x',
      auditUser_id: 1,
    })
    .returning({ id: user.id });
  made.users.push(u!.id);
  return u!.id;
}

afterEach(async () => {
  if (!live) return;
  if (made.users.length > 0) await db.delete(user).where(inArray(user.id, made.users));
  if (made.roles.length > 0) {
    await db.delete(rolePermission).where(inArray(rolePermission.role_id, made.roles));
    await db.delete(role).where(inArray(role.id, made.roles));
  }
  if (made.permissions.length > 0) {
    await db.delete(permission).where(inArray(permission.id, made.permissions));
  }
  made.users.length = 0;
  made.roles.length = 0;
  made.permissions.length = 0;
});

describe.runIf(live)('the validity window', () => {
  it('grants from validFrom INCLUSIVE — a grant made now is live now', async () => {
    // Exclusive here would leave a moment where someone just given a role
    // still cannot use it, which reads as the grant having failed.
    const userId = await seedUser('inclusive');
    const roleId = await seedRole('reader', 'read');
    const at = new Date();
    await roleRepository.grantRole(userId, roleId, actor, at);
    expect(await roleRepository.permissionNamesForUser(userId, at)).toEqual([`${tag}:read`]);
  });

  it('is not live before validFrom', async () => {
    const userId = await seedUser('future');
    const roleId = await seedRole('future', 'read');
    const from = new Date(Date.now() + 60_000);
    await roleRepository.grantRole(userId, roleId, actor, from);
    expect(await roleRepository.permissionNamesForUser(userId, new Date())).toEqual([]);
    expect(await roleRepository.permissionNamesForUser(userId, from)).toHaveLength(1);
  });

  it('revokes at validTo EXCLUSIVE — a revoke takes effect immediately', async () => {
    // Inclusive here would leave a revoked role answering yes for one more
    // instant, which is the direction that actually matters.
    const userId = await seedUser('revoke');
    const roleId = await seedRole('revoked', 'read');
    await roleRepository.grantRole(userId, roleId, actor, new Date(Date.now() - 60_000));
    const at = new Date();
    await roleRepository.revokeRole(userId, roleId, actor, at);
    expect(await roleRepository.permissionNamesForUser(userId, at)).toEqual([]);
  });

  it('still answers for the window the role WAS held', async () => {
    // The whole reason a revoke closes a range instead of deleting the row.
    const userId = await seedUser('history');
    const roleId = await seedRole('historic', 'read');
    const from = new Date(Date.now() - 120_000);
    const until = new Date(Date.now() - 60_000);
    await roleRepository.grantRole(userId, roleId, actor, from);
    await roleRepository.revokeRole(userId, roleId, actor, until);
    expect(await roleRepository.permissionNamesForUser(userId, new Date())).toEqual([]);
    const midway = new Date(from.getTime() + 30_000);
    expect(await roleRepository.permissionNamesForUser(userId, midway)).toEqual([`${tag}:read`]);
  });

  it('unions the permissions of every role held, without duplicates', async () => {
    // Grants are positive only, so two roles cannot disagree — the union IS
    // the rule, and it is what makes holding several safe.
    const userId = await seedUser('union');
    const readerId = await seedRole('r', 'read');
    const writerId = await seedRole('w', 'write');
    await roleRepository.grantRole(userId, readerId, actor);
    await roleRepository.grantRole(userId, writerId, actor);
    const names = await roleRepository.permissionNamesForUser(userId, new Date());
    expect([...names].sort()).toEqual([`${tag}:read`, `${tag}:write`]);
  });

  it('revoking one role leaves the others untouched', async () => {
    const userId = await seedUser('partial');
    const readerId = await seedRole('pr', 'read');
    const writerId = await seedRole('pw', 'write');
    await roleRepository.grantRole(userId, readerId, actor);
    await roleRepository.grantRole(userId, writerId, actor);
    await roleRepository.revokeRole(userId, writerId, actor);
    expect(await roleRepository.permissionNamesForUser(userId, new Date())).toEqual([
      `${tag}:read`,
    ]);
  });

  it('granting a role twice does not open a second range', async () => {
    // Two open ranges for one pair are one fact recorded twice; closing one
    // would leave the other granting access nobody meant to keep.
    const userId = await seedUser('idempotent');
    const roleId = await seedRole('once', 'read');
    await roleRepository.grantRole(userId, roleId, actor);
    await roleRepository.grantRole(userId, roleId, actor);
    const open = await db
      .select({ id: roleAssignment.id })
      .from(roleAssignment)
      .where(eq(roleAssignment.user_id, userId));
    expect(open).toHaveLength(1);
    // ...and one revoke is therefore enough to remove it.
    await roleRepository.revokeRole(userId, roleId, actor);
    expect(await roleRepository.permissionNamesForUser(userId, new Date())).toEqual([]);
  });

  it('a user with no assignments holds nothing', async () => {
    // The migration's whole risk: every existing user must come across with
    // an assignment, or they silently lose all access.
    const userId = await seedUser('bare');
    expect(await roleRepository.permissionNamesForUser(userId, new Date())).toEqual([]);
  });

  it('counts only the people holding a role right now', async () => {
    const userId = await seedUser('holder');
    const roleId = await seedRole('counted', 'read');
    await roleRepository.grantRole(userId, roleId, actor);
    expect(await roleRepository.holderCount(roleId, new Date())).toBe(1);
    await roleRepository.revokeRole(userId, roleId, actor);
    expect(await roleRepository.holderCount(roleId, new Date())).toBe(0);
  });
});

describe.runIf(live)('deleting a role', () => {
  it('a refused delete is a 409 and the role keeps its grants', async () => {
    // A CLOSED assignment still names the role, and the key is RESTRICT, so
    // the database refuses — past the service's open-holder check, which is
    // exactly the case that used to strip the grants and then answer 500.
    const userId = await seedUser('refused');
    const roleId = await seedRole('refused', 'read');
    await roleRepository.grantRole(userId, roleId, actor, new Date(Date.now() - 60_000));
    await roleRepository.revokeRole(userId, roleId, actor);
    await expect(roleRepository.removeRole(roleId)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining('role_assignment'),
    });
    expect(await roleRepository.findById(roleId)).toBeDefined();
    expect(await roleRepository.permissionNamesFor(roleId)).toEqual([`${tag}:read`]);
  });

  it('a role nothing names deletes, grants and all', async () => {
    const roleId = await seedRole('unused', 'read');
    await roleRepository.removeRole(roleId);
    expect(await roleRepository.findById(roleId)).toBeUndefined();
    expect(await roleRepository.permissionNamesFor(roleId)).toEqual([]);
  });
});
