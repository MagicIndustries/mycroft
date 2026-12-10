import { describe, expect, it } from 'vitest';
import {
  copyableRoles,
  filterGroups,
  groupKeys,
  groupState,
  mergeCapabilities,
  toggleCapability,
  toggleGroup,
} from './capabilityGrouping.js';

const posts = { id: 'post', title: 'Posts', actions: { read: 'r', create: 'c', delete: 'd' } };

describe('capability grouping', () => {
  it('derives full keys from the group', () => {
    expect(groupKeys(posts)).toEqual(['post:read', 'post:create', 'post:delete']);
  });

  it('reports none / some / all for the heading checkbox', () => {
    expect(groupState(new Set(), posts)).toBe('none');
    expect(groupState(new Set(['post:read']), posts)).toBe('some');
    expect(groupState(new Set(['post:read', 'post:create', 'post:delete']), posts)).toBe('all');
  });

  it('toggles one capability without disturbing others', () => {
    const next = toggleCapability(new Set(['post:read']), 'post:create');
    expect([...next].sort()).toEqual(['post:create', 'post:read']);
    expect(toggleCapability(next, 'post:read').has('post:read')).toBe(false);
  });

  it('group toggle selects all until all are selected, then clears the group only', () => {
    const some = new Set(['post:read', 'user:read']);
    const all = toggleGroup(some, posts);
    expect(groupState(all, posts)).toBe('all');
    expect(all.has('user:read')).toBe(true); // other groups untouched
    const cleared = toggleGroup(all, posts);
    expect(groupState(cleared, posts)).toBe('none');
    expect(cleared.has('user:read')).toBe(true);
  });
});

describe('filterGroups', () => {
  const users = { id: 'user', title: 'Users', actions: { read: 'see accounts', lock: 'lock out' } };
  const all = [posts, users];

  it('returns every group untouched for an empty or whitespace query', () => {
    expect(filterGroups(all, '')).toEqual(all);
    expect(filterGroups(all, '   ')).toEqual(all);
  });

  it('a title or id match keeps the whole group', () => {
    expect(filterGroups(all, 'posts')).toEqual([posts]);
    expect(filterGroups(all, 'USER')).toEqual([users]);
  });

  it('an action match keeps only the matching actions', () => {
    expect(filterGroups(all, 'lock')).toEqual([
      { id: 'user', title: 'Users', actions: { lock: 'lock out' } },
    ]);
  });

  it('matches against the full key and the description', () => {
    expect(filterGroups(all, 'user:read')).toEqual([
      { id: 'user', title: 'Users', actions: { read: 'see accounts' } },
    ]);
    expect(filterGroups(all, 'accounts')).toEqual([
      { id: 'user', title: 'Users', actions: { read: 'see accounts' } },
    ]);
  });

  it('drops groups with no matches, returning [] when nothing matches', () => {
    expect(filterGroups(all, 'zebra')).toEqual([]);
  });
});

describe('mergeCapabilities', () => {
  it('unions the granted keys into the selection without duplicates', () => {
    const next = mergeCapabilities(new Set(['post:read']), ['post:read', 'user:read']);
    expect([...next].sort()).toEqual(['post:read', 'user:read']);
  });

  it("never copies '*' and leaves the input set unmutated", () => {
    const selected = new Set(['post:read']);
    const next = mergeCapabilities(selected, ['*', 'user:lock']);
    expect(next.has('*')).toBe(false);
    expect(next.has('user:lock')).toBe(true);
    expect([...selected]).toEqual(['post:read']);
  });
});

describe('copyableRoles', () => {
  const roles = [
    { id: 1, name: 'system', capabilities: [] },
    { id: 2, name: 'Superuser', capabilities: ['*'] },
    { id: 3, name: 'Admin', capabilities: ['role:read', 'user:read'] },
    { id: 4, name: 'Team', capabilities: [] },
  ];

  it("keeps only roles with grantable (non-'*') capabilities", () => {
    expect(copyableRoles(roles).map((r) => r.name)).toEqual(['Admin']);
  });

  it('excludes the role being edited', () => {
    expect(copyableRoles(roles, 4).map((r) => r.name)).toEqual(['Admin']);
    // The collapse case (the RoleForm empty-dropdown bug): editing the only
    // copyable role must yield [], which the form explains rather than
    // rendering a dead dropdown.
    expect(copyableRoles(roles, 3)).toEqual([]);
  });

  it("a '*' holder with extra explicit grants is still copyable", () => {
    const withHybrid = [...roles, { id: 5, name: 'hybrid', capabilities: ['*', 'role:read'] }];
    expect(copyableRoles(withHybrid, 3).map((r) => r.name)).toEqual(['hybrid']);
  });
});
