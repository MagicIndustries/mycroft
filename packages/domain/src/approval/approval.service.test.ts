import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Row {
  id: number;
  session_id: number;
  status: string;
  message: string | null;
  decidedAt: Date | null;
}
const rows: Row[] = [];

vi.mock('./approval.service.base.js', () => ({
  approvalServiceBase: {
    findById: vi.fn(async (id: number) => rows.find((r) => r.id === id)),
    create: vi.fn(async (data: Omit<Row, 'id'>) => {
      const row = { ...data, id: rows.length + 1 };
      rows.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: Partial<Row>) =>
      Object.assign(rows.find((r) => r.id === id) as Row, patch),
    ),
  },
}));
vi.mock('./approval.repository.js', () => ({ approvalRepository: {} }));

import { approvalService, summarise } from './approval.service.js';

const actor = { id: 1, can: () => true };
const never = new Promise<void>(() => undefined);
const open = () =>
  approvalService.open({ session_id: 9, tool: 'Bash', input: { command: 'ls' } }, actor);

beforeEach(() => {
  rows.length = 0;
});

describe('summarise', () => {
  it('names the tool and the command, path or address it was given', () => {
    expect(summarise('Bash', { command: 'git   push\n origin' })).toBe('Bash: git push origin');
    expect(summarise('Write', { file_path: '/a/b.ts', content: 'x' })).toBe('Write: /a/b.ts');
  });

  it('falls back to the whole input for a tool it does not know', () => {
    expect(summarise('Odd', { depth: 2 })).toBe('Odd: {"depth":2}');
  });
});

describe('approvalService', () => {
  it('hands an answer to the session that is waiting for it', async () => {
    const row = await open();
    const outcome = approvalService.wait(row.id, never);
    expect(approvalService.isHeld(row.id)).toBe(true);
    await approvalService.decide(row.id, { decision: 'allow', message: null }, actor);
    expect(await outcome).toEqual({ decision: 'allow', message: null });
    expect(rows[0]?.status).toBe('allowed');
    expect(approvalService.isHeld(row.id)).toBe(false);
  });

  it('refuses a second answer', async () => {
    const row = await open();
    void approvalService.wait(row.id, never);
    await approvalService.decide(row.id, { decision: 'deny', message: 'no' }, actor);
    expect(
      await approvalService.decide(row.id, { decision: 'allow', message: null }, actor),
    ).toEqual({ error: 'That was already answered.' });
    expect(rows[0]?.status).toBe('denied');
  });

  it('ends the wait when the session drops its request', async () => {
    const row = await open();
    let drop: () => void = () => undefined;
    const outcome = approvalService.wait(row.id, new Promise<void>((r) => (drop = r)));
    drop();
    expect(await outcome).toBe('gone');
  });

  it('ends the wait when nobody answers in time', async () => {
    const row = await open();
    expect(await approvalService.wait(row.id, never, 5)).toBe('timeout');
  });

  it('withdraws an approval nobody is waiting on rather than pretending to answer it', async () => {
    const row = await open();
    const result = await approvalService.decide(
      row.id,
      { decision: 'allow', message: null },
      actor,
    );
    expect(result).toHaveProperty('error');
    expect(rows[0]?.status).toBe('withdrawn');
  });
});
