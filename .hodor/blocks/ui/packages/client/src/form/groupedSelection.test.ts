import { describe, expect, it } from 'vitest';
import {
  filterCheckGroups,
  groupCheckState,
  toggleCheckGroup,
  toggleKey,
  type CheckGroup,
} from './groupedSelection.js';

const posts: CheckGroup = {
  id: 'post',
  title: 'Posts',
  items: [
    { key: 'post:read', label: 'read', help: 'see posts' },
    { key: 'post:create', label: 'create' },
    { key: 'post:delete', label: 'delete' },
  ],
};
const flags: CheckGroup = {
  id: 'flags',
  title: 'Feature flags',
  items: [{ key: 'flag.beta', label: 'beta', help: 'early access' }],
};

describe('groupCheckState', () => {
  it('reports none / some / all', () => {
    expect(groupCheckState(new Set(), posts)).toBe('none');
    expect(groupCheckState(new Set(['post:read']), posts)).toBe('some');
    expect(groupCheckState(new Set(['post:read', 'post:create', 'post:delete']), posts)).toBe(
      'all',
    );
  });
});

describe('toggleKey / toggleCheckGroup', () => {
  it('toggles one key without disturbing others', () => {
    const next = toggleKey(new Set(['post:read']), 'post:create');
    expect([...next].sort()).toEqual(['post:create', 'post:read']);
    expect(toggleKey(next, 'post:read').has('post:read')).toBe(false);
  });

  it('group toggle fills until full, then clears only its own keys', () => {
    const some = new Set(['post:read', 'flag.beta']);
    const all = toggleCheckGroup(some, posts);
    expect(groupCheckState(all, posts)).toBe('all');
    expect(all.has('flag.beta')).toBe(true);
    const cleared = toggleCheckGroup(all, posts);
    expect(groupCheckState(cleared, posts)).toBe('none');
    expect(cleared.has('flag.beta')).toBe(true);
  });
});

describe('filterCheckGroups', () => {
  it('returns all groups for an empty query; matches title, key, label, help', () => {
    expect(filterCheckGroups([posts, flags], '  ')).toEqual([posts, flags]);
    expect(filterCheckGroups([posts, flags], 'posts')).toEqual([posts]);
    expect(filterCheckGroups([posts, flags], 'early')).toEqual([flags]);
    expect(filterCheckGroups([posts, flags], 'post:create')).toEqual([
      { ...posts, items: [posts.items[1]] },
    ]);
  });

  it('drops groups with no matches', () => {
    expect(filterCheckGroups([posts, flags], 'zebra')).toEqual([]);
  });
});
