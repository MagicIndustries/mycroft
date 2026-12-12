import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = new Map<number, Record<string, unknown>>();
const uses: Record<string, unknown>[] = [];
let live = false;

vi.mock('./secret.repository.js', () => ({
  secretRepository: {
    findById: vi.fn(async (id: number) => rows.get(id)),
    exists: vi.fn(async (where: { name: string }) =>
      [...rows.values()].some((row) => row['name'] === where.name),
    ),
    create: vi.fn(async (data: object, actor: { id: number }) => {
      const row = { id: rows.size + 1, ...data, createdBy: actor.id, updatedBy: actor.id };
      rows.set(row.id, row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: object) => {
      const row = { ...rows.get(id), ...patch };
      rows.set(id, row);
      return row;
    }),
    remove: vi.fn(async (id: number) => rows.delete(id)),
  },
}));
vi.mock('../secretGrant/secretGrant.service.js', () => ({
  secretGrantService: { findLive: vi.fn(async () => (live ? { id: 1 } : undefined)) },
}));
vi.mock('../secretUse/secretUse.service.js', () => ({
  secretUseService: { create: vi.fn(async (data: Record<string, unknown>) => uses.push(data)) },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));
vi.mock('#providers', async () => {
  const { createSecrets } = await import('./secretsProvider.js');
  return {
    secrets: createSecrets({
      default: 'first',
      adapters: { first: { driver: 'memory' }, second: { driver: 'memory' } },
    }),
  };
});

import { secretService, summaryOf } from './secret.service.js';

const actor = { id: 42, can: () => true };
const input = {
  name: 'customerio-read',
  service: 'customer.io',
  level: 'read' as const,
  environment: 'any' as const,
  organisation: 'emagineer',
  project_id: null,
  description: null,
  value: 'key-one',
};

async function stored() {
  const row = await secretService.store(input, actor);
  if ('error' in row) throw new Error(row.error);
  return row;
}

describe('secretService', () => {
  beforeEach(() => {
    rows.clear();
    uses.length = 0;
    live = false;
  });

  it('records the acting user and keeps the value out of the record', async () => {
    const row = await stored();
    expect(row.createdBy).toBe(42);
    expect(row.provider).toBe('first');
    expect(JSON.stringify(row)).not.toContain('key-one');
    expect(summaryOf(row)).not.toHaveProperty('ref');
  });

  it('refuses a second secret with the same name', async () => {
    await stored();
    expect(await secretService.store(input, actor)).toEqual({
      error: 'Another secret already has that name.',
    });
  });

  it('gives the value to the operator and logs the use', async () => {
    const row = await stored();
    expect(
      await secretService.reveal(row.id, { session_id: null, purpose: 'check' }, actor),
    ).toEqual({ value: 'key-one' });
    expect(uses).toEqual([
      { secret_id: row.id, session_id: null, purpose: 'check', outcome: 'used' },
    ]);
  });

  it('refuses a session with no grant, and logs the refusal', async () => {
    const row = await stored();
    const answer = await secretService.reveal(row.id, { session_id: 7, purpose: 'deploy' }, actor);
    expect(answer).toEqual({ error: 'This session has not been granted that secret.' });
    expect(uses[0]).toMatchObject({ session_id: 7, outcome: 'refused' });
  });

  it('gives the value to a session that holds a grant', async () => {
    const row = await stored();
    live = true;
    expect(await secretService.reveal(row.id, { session_id: 7, purpose: 'deploy' }, actor)).toEqual(
      {
        value: 'key-one',
      },
    );
  });

  it('returns the new value after a rotation', async () => {
    const row = await stored();
    const rotated = await secretService.rotate(row.id, 'key-two', actor, new Date('2026-12-12'));
    expect(rotated).toMatchObject({ rotatedAt: new Date('2026-12-12') });
    expect(
      await secretService.reveal(row.id, { session_id: null, purpose: 'check' }, actor),
    ).toEqual({ value: 'key-two' });
  });

  it('moves a value to another adapter without changing it', async () => {
    const row = await stored();
    const moved = await secretService.move(row.id, 'second', actor);
    expect(moved?.provider).toBe('second');
    expect(
      await secretService.reveal(row.id, { session_id: null, purpose: 'check' }, actor),
    ).toEqual({ value: 'key-one' });
  });

  it('refuses a rename onto a name in use', async () => {
    const row = await stored();
    await secretService.store({ ...input, name: 'customerio-write' }, actor);
    expect(await secretService.describe(row.id, { name: 'customerio-write' }, actor)).toEqual({
      error: 'Another secret already has that name.',
    });
  });

  it('gives up the value of a retired secret and keeps its record', async () => {
    const row = await stored();
    const retired = await secretService.retire(row.id, actor, new Date('2026-12-12'));
    expect(retired).toMatchObject({ ref: '', retiredAt: new Date('2026-12-12') });
    expect(
      await secretService.reveal(row.id, { session_id: null, purpose: 'check' }, actor),
    ).toEqual({ error: 'That secret has been retired; its value is gone.' });
    expect(uses.at(-1)).toMatchObject({ outcome: 'refused' });
    expect(await secretService.rotate(row.id, 'again', actor)).toHaveProperty('error');
  });
});
