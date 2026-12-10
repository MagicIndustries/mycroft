import { describe, it, expect, vi, beforeEach } from 'vitest';

interface StoredUser {
  id: number;
  email: string;
  passwordHash: string;
  auditUser_id: number;
}

const store: { rows: StoredUser[] } = { rows: [] };

vi.mock('./user.repository.js', () => ({
  userRepository: {
    create: vi.fn(async (data: { email: string; passwordHash: string }, actor: { id: number }) => {
      const row = { id: store.rows.length + 1, ...data, auditUser_id: actor.id };
      store.rows.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: Partial<StoredUser>) => {
      const row = store.rows.find((r) => r.id === id);
      if (row) Object.assign(row, patch);
      return row;
    }),
    findById: vi.fn(async (id: number) => store.rows.find((r) => r.id === id)),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));
vi.mock('../role/role.repository.js', () => ({
  roleRepository: {
    findById: vi.fn(async (id: number) => (id === 9 ? undefined : { id, name: `role-${id}` })),
    permissionNamesFor: vi.fn(async (id: number) =>
      id === 7 ? ['post:read', 'post:create'] : ['post:read'],
    ),
    grantRole: vi.fn(async (user_id: number, role_id: number) => {
      held.push([user_id, role_id]);
    }),
    revokeRole: vi.fn(async (user_id: number, role_id: number) => {
      held = held.filter(([u, r]) => !(u === user_id && r === role_id));
    }),
  },
}));

/** Which (user, role) pairs the mocked repository currently holds open. */
let held: Array<[number, number]> = [];

import { userService } from './user.service.js';

const actor = { id: 42, can: () => true };
const create = { email: 'a@b.co', password: 'correct horse battery' };

describe('userService', () => {
  it('hashes the password on create — the digest lands, the plain text does not', async () => {
    const row = await userService.create(create, actor);
    expect(row.auditUser_id).toBe(42);
    expect(row.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(JSON.stringify(row)).not.toContain('correct horse battery');
  });

  it('verifyPassword accepts the original and rejects an imposter', async () => {
    const row = await userService.create(create, actor);
    expect(await userService.verifyPassword(row.id, 'correct horse battery')).toBe(true);
    expect(await userService.verifyPassword(row.id, 'wrong')).toBe(false);
    expect(await userService.verifyPassword(9999, 'correct horse battery')).toBe(false);
  });

  it('setPassword rotates the digest', async () => {
    const row = await userService.create(create, actor);
    const before = row.passwordHash;
    await userService.setPassword(row.id, 'an entirely new phrase', actor);
    expect(await userService.verifyPassword(row.id, 'an entirely new phrase')).toBe(true);
    expect(await userService.verifyPassword(row.id, 'correct horse battery')).toBe(false);
    expect(store.rows.find((r) => r.id === row.id)!.passwordHash).not.toBe(before);
  });
});

describe('userService.assignRole (subset rule)', () => {
  beforeEach(() => {
    held = [];
  });

  it('assigns when the actor holds every capability the role grants', async () => {
    const row = await userService.create(create, actor); // actor.can always true
    await userService.assignRole(row.id, 7, true, actor);
    expect(held).toContainEqual([row.id, 7]);
  });

  it("refuses when the role grants beyond the actor's own set", async () => {
    const limited = { id: 5, can: (p: string) => p === 'post:read' || p === 'user:assign-role' };
    const row = await userService.create({ ...create, email: 'c@d.co' }, actor);
    // role 7 grants post:create too — above the assigner's level.
    await expect(userService.assignRole(row.id, 7, true, limited)).rejects.toThrowError(
      /forbidden/i,
    );
    expect(held).toEqual([]);
    // role 3 grants only post:read — within it.
    await userService.assignRole(row.id, 3, true, limited);
    expect(held).toContainEqual([row.id, 3]);
  });

  it('applies the same subset rule to REVOKING', async () => {
    // Otherwise "strip their admin, then grant it to me" is an escalation in
    // two steps instead of one.
    const limited = { id: 5, can: (p: string) => p === 'post:read' || p === 'user:assign-role' };
    const row = await userService.create({ ...create, email: 'g@h.co' }, actor);
    await userService.assignRole(row.id, 7, true, actor);
    await expect(userService.assignRole(row.id, 7, false, limited)).rejects.toThrowError(
      /forbidden/i,
    );
    expect(held).toContainEqual([row.id, 7]);
  });

  it('holding a second role does not disturb the first', async () => {
    // The union is the whole rule: positive grants only, so two roles cannot
    // disagree and neither replaces the other.
    const row = await userService.create({ ...create, email: 'i@j.co' }, actor);
    await userService.assignRole(row.id, 3, true, actor);
    await userService.assignRole(row.id, 7, true, actor);
    expect(held).toContainEqual([row.id, 3]);
    expect(held).toContainEqual([row.id, 7]);
  });

  it('revoking closes one role and leaves the others', async () => {
    const row = await userService.create({ ...create, email: 'k@l.co' }, actor);
    await userService.assignRole(row.id, 3, true, actor);
    await userService.assignRole(row.id, 7, true, actor);
    await userService.assignRole(row.id, 7, false, actor);
    expect(held).toContainEqual([row.id, 3]);
    expect(held).not.toContainEqual([row.id, 7]);
  });

  it('unknown user or role is NotFound', async () => {
    await expect(userService.assignRole(999, 3, true, actor)).rejects.toThrowError(/not found/i);
    const row = await userService.create({ ...create, email: 'e@f.co' }, actor);
    await expect(userService.assignRole(row.id, 9, true, actor)).rejects.toThrowError(/not found/i);
  });
});
