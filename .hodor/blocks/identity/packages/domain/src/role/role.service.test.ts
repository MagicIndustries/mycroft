import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CapabilityGroup } from '@hodor/core';

const state = {
  roles: [] as Array<{ id: number; name: string }>,
  permissions: [] as Array<{ id: number; name: string }>,
  grants: [] as Array<[number, number]>,
  usersByRole: {} as Record<number, number>,
  applied: new Set<string>(),
};

vi.mock('./role.repository.js', () => ({
  roleRepository: {
    findById: vi.fn(async (id: number) => state.roles.find((r) => r.id === id)),
    findByName: vi.fn(async (name: string) => state.roles.find((r) => r.name === name)),
    findManyWithPermissions: vi.fn(async () =>
      state.roles.map((r) => ({
        ...r,
        permissions: state.grants
          .filter(([role_id]) => role_id === r.id)
          .map(([, pid]) => state.permissions.find((p) => p.id === pid)!.name),
      })),
    ),
    findPermissionByName: vi.fn(async (name: string) =>
      state.permissions.find((p) => p.name === name),
    ),
    // Holders come from assignments now, not a column on the user.
    holderCount: vi.fn(async (role_id: number) => state.usersByRole[role_id] ?? 0),
    permissionNamesFor: vi.fn(async (role_id: number) =>
      state.grants
        .filter(([r]) => r === role_id)
        .map(([, pid]) => state.permissions.find((p) => p.id === pid)!.name),
    ),
    create: vi.fn(async (name: string) => {
      const row = { id: state.roles.length + 1, name };
      state.roles.push(row);
      return row;
    }),
    rename: vi.fn(async (id: number, name: string) => {
      const row = state.roles.find((r) => r.id === id);
      if (row) row.name = name;
    }),
    removeRole: vi.fn(async (id: number) => {
      state.roles = state.roles.filter((r) => r.id !== id);
      state.grants = state.grants.filter(([r]) => r !== id);
    }),
    findOrCreatePermission: vi.fn(async (name: string) => {
      const found = state.permissions.find((p) => p.name === name);
      if (found) return found.id;
      const row = { id: state.permissions.length + 1, name };
      state.permissions.push(row);
      return row.id;
    }),
    grant: vi.fn(async (role_id: number, permission_id: number) => {
      if (!state.grants.some(([r, p]) => r === role_id && p === permission_id))
        state.grants.push([role_id, permission_id]);
    }),
    revoke: vi.fn(async (role_id: number, permission_id: number) => {
      state.grants = state.grants.filter(([r, p]) => !(r === role_id && p === permission_id));
    }),
    appliedGrants: vi.fn(async () => new Set(state.applied)),
    markGrantApplied: vi.fn(async (role_name: string, capability: string) => {
      state.applied.add(`${role_name}\u0000${capability}`);
    }),
    permissionNamesHeldByNoRole: vi.fn(async () =>
      state.permissions
        .filter((p) => !state.grants.some(([, pid]) => pid === p.id))
        .map((p) => p.name)
        .sort(),
    ),
    findMany: vi.fn(
      async (query: {
        page: number;
        pageSize: number;
        sortBy: 'id' | 'name';
        sortDir: 'asc' | 'desc';
        q?: string;
      }) => {
        let rows = [...state.roles];
        if (query.q) {
          const needle = query.q.toLowerCase();
          rows = rows.filter((r) => r.name.toLowerCase().includes(needle));
        }
        rows.sort((a, b) => {
          const av = a[query.sortBy];
          const bv = b[query.sortBy];
          const cmp = av < bv ? -1 : av > bv ? 1 : 0;
          return query.sortDir === 'asc' ? cmp : -cmp;
        });
        const total = rows.length;
        const start = (query.page - 1) * query.pageSize;
        const items = rows.slice(start, start + query.pageSize).map((r) => ({
          ...r,
          permissions: state.grants
            .filter(([role_id]) => role_id === r.id)
            .map(([, pid]) => state.permissions.find((p) => p.id === pid)!.name),
        }));
        return { items, total };
      },
    ),
  },
}));

vi.mock('../user/user.repository.js', () => ({
  userRepository: {
    count: vi.fn(async () => 0),
  },
}));

vi.mock('#events', () => ({ events: { emit: vi.fn(async () => {}) } }));

import { roleService } from './role.service.js';

const superuser = { id: 1, can: () => true };
// A non-superuser admin: holds everything except '*'.
const admin = { id: 2, can: (p: string) => p !== '*' };

beforeEach(() => {
  state.roles = [{ id: 1, name: 'Superuser' }];
  state.permissions = [{ id: 1, name: '*' }];
  state.grants = [[1, 1]];
  state.applied = new Set();
  state.usersByRole = {};
});

describe('roleService', () => {
  it('lists roles with their capability names', async () => {
    expect(await roleService.list()).toEqual([{ id: 1, name: 'Superuser', capabilities: ['*'] }]);
  });

  it('create builds the role with its grant set; duplicate names refuse', async () => {
    const editor = await roleService.create(
      { name: 'editor', capabilities: ['post:read', 'post:create'] },
      superuser,
    );
    expect(editor).toEqual({ id: 2, name: 'editor', capabilities: ['post:read', 'post:create'] });
    await expect(
      roleService.create({ name: 'editor', capabilities: [] }, superuser),
    ).rejects.toThrowError(/exists/i);
  });

  it('writes are superuser-only — a full admin without * is Forbidden', async () => {
    await expect(
      roleService.create({ name: 'editor', capabilities: [] }, admin),
    ).rejects.toThrowError(/forbidden/i);
    await expect(
      roleService.update(1, { name: 'x', capabilities: [] }, admin),
    ).rejects.toThrowError(/forbidden/i);
    await expect(roleService.remove(1, admin)).rejects.toThrowError(/forbidden/i);
  });

  it("the wildcard '*' is never grantable via the API", async () => {
    await expect(
      roleService.create({ name: 'sneaky', capabilities: ['*'] }, superuser),
    ).rejects.toThrowError(/wildcard/i);
  });

  it('superuser roles are immutable via the API', async () => {
    await expect(
      roleService.update(1, { name: 'admin', capabilities: ['post:read'] }, superuser),
    ).rejects.toThrowError(/superuser/i);
    await expect(roleService.remove(1, superuser)).rejects.toThrowError(/superuser/i);
  });

  it('update renames and diffs the grant set', async () => {
    await roleService.create({ name: 'editor', capabilities: ['post:read'] }, superuser);
    const updated = await roleService.update(
      2,
      { name: 'writer', capabilities: ['post:create'] },
      superuser,
    );
    expect(updated).toEqual({ id: 2, name: 'writer', capabilities: ['post:create'] });
  });

  it('remove refuses while users hold the role', async () => {
    await roleService.create({ name: 'editor', capabilities: [] }, superuser);
    state.usersByRole[2] = 3;
    await expect(roleService.remove(2, superuser)).rejects.toThrowError(/hold this role/i);
    state.usersByRole[2] = 0;
    await roleService.remove(2, superuser);
    expect(state.roles.map((r) => r.name)).toEqual(['Superuser']);
  });

  it('syncDeclaredCapabilities upserts every declared key, idempotently', async () => {
    const groups: CapabilityGroup[] = [
      { id: 'post', title: 'Posts', actions: { read: 'r', create: 'c' } },
      { id: 'media', title: 'Media', actions: { link: 'l' } },
    ];
    await roleService.syncDeclaredCapabilities(groups, superuser);
    await roleService.syncDeclaredCapabilities(groups, superuser);
    expect(state.permissions.map((p) => p.name)).toEqual([
      '*',
      'post:read',
      'post:create',
      'media:link',
    ]);
  });
});

// The query surface every other generated list has (identity-list-surfaces/01):
// paging, sorting and search, threaded through to the repository and mapped
// back to the same { capabilities } shape as list().
describe('findMany', () => {
  beforeEach(() => {
    state.roles.push(
      { id: 2, name: 'Editor' },
      { id: 3, name: 'Writer' },
      { id: 4, name: 'Admin' },
      { id: 5, name: 'Contributor' },
    );
  });

  it('pages results and reports the true total, not the page size', async () => {
    const page1 = await roleService.findMany({
      page: 1,
      pageSize: 2,
      sortBy: 'id',
      sortDir: 'asc',
    });
    expect(page1.items.map((r) => r.id)).toEqual([1, 2]);
    expect(page1.total).toBe(5);

    const page2 = await roleService.findMany({
      page: 2,
      pageSize: 2,
      sortBy: 'id',
      sortDir: 'asc',
    });
    expect(page2.items.map((r) => r.id)).toEqual([3, 4]);
    expect(page2.total).toBe(5);

    const page3 = await roleService.findMany({
      page: 3,
      pageSize: 2,
      sortBy: 'id',
      sortDir: 'asc',
    });
    expect(page3.items.map((r) => r.id)).toEqual([5]);
    expect(page3.total).toBe(5);
  });

  it('sorts by a real column (name), either direction', async () => {
    const ascending = await roleService.findMany({
      page: 1,
      pageSize: 10,
      sortBy: 'name',
      sortDir: 'asc',
    });
    expect(ascending.items.map((r) => r.name)).toEqual([
      'Admin',
      'Contributor',
      'Editor',
      'Superuser',
      'Writer',
    ]);

    const descending = await roleService.findMany({
      page: 1,
      pageSize: 10,
      sortBy: 'name',
      sortDir: 'desc',
    });
    expect(descending.items.map((r) => r.name)).toEqual([
      'Writer',
      'Superuser',
      'Editor',
      'Contributor',
      'Admin',
    ]);
  });

  it('q matches roles by name, case-insensitively', async () => {
    const result = await roleService.findMany({
      page: 1,
      pageSize: 10,
      sortBy: 'id',
      sortDir: 'asc',
      q: 'EDIT',
    });
    expect(result.items.map((r) => r.name)).toEqual(['Editor']);
    expect(result.total).toBe(1);
  });

  it('q that matches nothing returns an empty page with total 0', async () => {
    const result = await roleService.findMany({
      page: 1,
      pageSize: 10,
      sortBy: 'id',
      sortDir: 'asc',
      q: 'nonexistent',
    });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('still maps permission names to capabilities on the paged rows', async () => {
    const result = await roleService.findMany({
      page: 1,
      pageSize: 1,
      sortBy: 'id',
      sortDir: 'asc',
    });
    expect(result.items).toEqual([{ id: 1, name: 'Superuser', capabilities: ['*'] }]);
  });
});

// The boot half of capability gating (.scratch/capability-gated-nav/04). The
// mechanism exists because upserting capability KEYS leaves them held by
// nobody, so a newly generated model is 403 for every role but a '*' holder.
describe('applyDeclaredGrants', () => {
  const grants = { Editor: ['post:read', 'post:create'] };

  it('grants each declared pair and creates the role it names', async () => {
    const result = await roleService.applyDeclaredGrants(grants, superuser);

    expect(result.rolesCreated).toEqual(['Editor']);
    expect(result.granted).toEqual(['Editor -> post:read', 'Editor -> post:create']);
    const editor = state.roles.find((r) => r.name === 'Editor')!;
    const held = state.grants
      .filter(([role_id]) => role_id === editor.id)
      .map(([, pid]) => state.permissions.find((p) => p.id === pid)!.name);
    expect(held.sort()).toEqual(['post:create', 'post:read']);
  });

  it('applies each pair exactly once, so a later boot is a no-op', async () => {
    await roleService.applyDeclaredGrants(grants, superuser);
    const second = await roleService.applyDeclaredGrants(grants, superuser);
    expect(second.granted).toEqual([]);
    expect(second.rolesCreated).toEqual([]);
  });

  it('does NOT re-grant what an admin revoked — the deploy must not undo it', async () => {
    // The property that rules out inferring "once" from whether the
    // permission row was new: a revoke has to stick across boots.
    await roleService.applyDeclaredGrants(grants, superuser);
    const editor = state.roles.find((r) => r.name === 'Editor')!;
    const readId = state.permissions.find((p) => p.name === 'post:read')!.id;
    state.grants = state.grants.filter(([r, p]) => !(r === editor.id && p === readId));

    await roleService.applyDeclaredGrants(grants, superuser);

    expect(state.grants.some(([r, p]) => r === editor.id && p === readId)).toBe(false);
  });

  it('grants a line added to the file months later, on the next boot', async () => {
    await roleService.applyDeclaredGrants(grants, superuser);
    const result = await roleService.applyDeclaredGrants(
      { Editor: ['post:read', 'post:create', 'post:publish'] },
      superuser,
    );
    expect(result.granted).toEqual(['Editor -> post:publish']);
  });

  it('does not resurrect a created role that was later deleted', async () => {
    await roleService.applyDeclaredGrants(grants, superuser);
    state.roles = state.roles.filter((r) => r.name !== 'Editor');

    const second = await roleService.applyDeclaredGrants(grants, superuser);

    expect(second.rolesCreated).toEqual([]);
    expect(state.roles.some((r) => r.name === 'Editor')).toBe(false);
  });

  it('grants onto a role that already exists rather than duplicating it', async () => {
    state.roles.push({ id: 2, name: 'Editor' });
    const result = await roleService.applyDeclaredGrants(grants, superuser);
    expect(result.rolesCreated).toEqual([]);
    expect(state.roles.filter((r) => r.name === 'Editor')).toHaveLength(1);
  });
});

// The reporting half (.scratch/capability-gated-nav/05): once the nav filters
// by capability, an ungranted model stops being visibly broken and becomes
// silently absent.
describe('unheldCapabilities', () => {
  beforeEach(() => {
    state.permissions.push(
      { id: 2, name: 'post:read' },
      { id: 3, name: 'post:publish' },
      { id: 4, name: 'audit:purge' },
    );
    state.grants.push([1, 2]); // Superuser holds post:read
  });

  it('reports declared keys no role holds', async () => {
    const { unheld } = await roleService.unheldCapabilities([]);
    expect(unheld).toContain('post:publish');
    expect(unheld).not.toContain('post:read');
  });

  it('keeps reserved keys apart, so a deliberate choice is not a defect', async () => {
    const { unheld, reserved } = await roleService.unheldCapabilities(['audit:purge']);
    expect(reserved).toEqual(['audit:purge']);
    expect(unheld).not.toContain('audit:purge');
  });

  it('says nothing is unheld once everything is granted', async () => {
    state.grants.push([1, 3], [1, 4]);
    const { unheld, reserved } = await roleService.unheldCapabilities([]);
    expect(unheld).toEqual([]);
    expect(reserved).toEqual([]);
  });
});
