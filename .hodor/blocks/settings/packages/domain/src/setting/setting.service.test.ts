import { describe, it, expect, vi, beforeEach } from 'vitest';

interface Row {
  userId: number;
  key: string;
  value: unknown;
  auditUser_id: number;
}

const store: { rows: Row[] } = { rows: [] };

vi.mock('./setting.repository.js', () => ({
  settingRepository: {
    findForUser: vi.fn(async (userId?: number) =>
      store.rows.filter((r) => r.userId === 0 || r.userId === userId),
    ),
    upsert: vi.fn(async (userId: number, key: string, value: unknown, actor: { id: number }) => {
      const existing = store.rows.find((r) => r.userId === userId && r.key === key);
      if (existing) Object.assign(existing, { value, auditUser_id: actor.id });
      else store.rows.push({ userId, key, value, auditUser_id: actor.id });
    }),
  },
}));

import { settingService } from './setting.service.js';

const actor = { id: 7, can: () => true };

beforeEach(() => {
  store.rows = [];
});

describe('settingService', () => {
  it('merges app defaults with the actor overriding per key', async () => {
    await settingService.setApp('theme', 'light', actor);
    await settingService.setApp('locale', 'en', actor);
    await settingService.setUser('theme', 'dark', actor);
    expect(await settingService.forActor(actor)).toEqual({ theme: 'dark', locale: 'en' });
  });

  it('anonymous readers get app settings only', async () => {
    await settingService.setApp('theme', 'light', actor);
    await settingService.setUser('theme', 'dark', actor);
    expect(await settingService.forActor(null)).toEqual({ theme: 'light' });
  });

  it('setUser upserts under the actor id; setApp under the sentinel 0', async () => {
    await settingService.setUser('theme', 'dark', actor);
    await settingService.setUser('theme', 'darker', actor);
    await settingService.setApp('theme', 'light', actor);
    expect(store.rows).toEqual([
      { userId: 7, key: 'theme', value: 'darker', auditUser_id: 7 },
      { userId: 0, key: 'theme', value: 'light', auditUser_id: 7 },
    ]);
  });

  it('forUser merges by bare id — for services acting on behalf of a user', async () => {
    await settingService.setApp('theme', 'light', actor);
    await settingService.setUser('theme', 'dark', actor);
    expect(await settingService.forUser(7)).toEqual({ theme: 'dark' });
    expect(await settingService.forUser(999)).toEqual({ theme: 'light' });
  });

  it('JSON values round-trip untouched', async () => {
    const value = { columns: ['id', 'email'], pageSize: 50 };
    await settingService.setUser('table:users', value, actor);
    const merged = await settingService.forActor(actor);
    expect(merged['table:users']).toEqual(value);
  });
});
