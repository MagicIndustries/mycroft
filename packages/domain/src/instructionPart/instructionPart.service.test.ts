import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = new Map<number, Record<string, unknown>>();
const versions: Record<string, unknown>[] = [];

vi.mock('./instructionPart.repository.js', () => ({
  instructionPartRepository: {
    create: vi.fn(async (data: Record<string, unknown>, actor: { id: number }) => {
      const row = { id: rows.size + 1, version: 1, ...data, createdBy: actor.id };
      rows.set(row.id, row);
      return row;
    }),
    findById: vi.fn(async (id: number) => rows.get(id)),
    exists: vi.fn(async (where: { name: string }) =>
      [...rows.values()].some((row) => row['name'] === where.name),
    ),
    update: vi.fn(async (id: number, patch: Record<string, unknown>) => {
      const row = { ...rows.get(id), ...patch };
      rows.set(id, row);
      return row;
    }),
  },
}));
vi.mock('../instructionPartVersion/instructionPartVersion.service.js', () => ({
  instructionPartVersionService: {
    create: vi.fn(async (data: Record<string, unknown>) => {
      versions.push(data);
      return data;
    }),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { instructionPartService as service } from './instructionPart.service.js';

const actor = { id: 42, can: () => true };
const draft = { name: 'house-rules', title: 'House rules', body: 'Be kind.' } as never;

beforeEach(() => {
  rows.clear();
  versions.length = 0;
});

describe('instructionPartService', () => {
  it('stamps the acting user on create and keeps the first text as version 1', async () => {
    const row = await service.create(draft, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
    expect(versions).toEqual([{ part_id: 1, version: 1, body: 'Be kind.', note: 'First version' }]);
  });

  it('answers a taken name with a problem, not a second part', async () => {
    await service.add(draft, actor);
    expect(await service.add(draft, actor)).toEqual({
      error: 'Another part already has that name.',
    });
    expect(rows.size).toBe(1);
  });

  it('makes the next version when the text changes, and keeps the note', async () => {
    await service.create(draft, actor);
    const row = await service.revise(1, { body: 'Be kind, and brief.', note: 'Shorter' }, actor);
    expect(row).toMatchObject({ version: 2, body: 'Be kind, and brief.' });
    expect(versions.at(-1)).toEqual({
      part_id: 1,
      version: 2,
      body: 'Be kind, and brief.',
      note: 'Shorter',
    });
  });

  it('keeps the version when only the description changes', async () => {
    await service.create(draft, actor);
    const row = await service.revise(1, { title: 'Rules of the house' }, actor);
    expect(row).toMatchObject({ version: 1, title: 'Rules of the house' });
    expect(versions).toHaveLength(1);
  });

  it('says nothing for a part that does not exist', async () => {
    expect(await service.revise(9, { body: 'x' }, actor)).toBeUndefined();
  });
});
