import { describe, expect, it, vi } from 'vitest';
import { createAlerts, logAdapter, memoryAdapter, type AlertAdapter } from './alertsProvider.js';

const alert = { kind: 'work' as const, title: 'core asks hodor', body: 'Add a retire action' };

describe('createAlerts', () => {
  it('sends to every channel', async () => {
    const a = memoryAdapter();
    const b = memoryAdapter();
    await createAlerts({ channels: [], adapters: [a, b] }).send(alert);
    expect(a.sent).toEqual([alert]);
    expect(b.sent).toEqual([alert]);
  });

  it('does not let one failing channel stop the others, or the caller', async () => {
    const broken: AlertAdapter = { name: 'broken', send: () => Promise.reject(new Error('down')) };
    const ok = memoryAdapter();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      createAlerts({ channels: [], adapters: [broken, ok] }).send(alert),
    ).resolves.toBeUndefined();
    expect(ok.sent).toHaveLength(1);
    quiet.mockRestore();
  });

  it('refuses a channel it does not know when it is built', () => {
    expect(() => createAlerts({ channels: ['pager'] })).toThrow(/Unknown alert channel "pager"/);
  });

  it('names its channels', () => {
    expect(createAlerts({ channels: ['log'] }).names).toEqual(['log']);
  });
});

describe('logAdapter', () => {
  it('writes one line saying what kind of alert it is', async () => {
    const lines: string[] = [];
    await logAdapter((line) => lines.push(line)).send(alert);
    expect(lines).toEqual(['[alert:work] core asks hodor — Add a retire action']);
  });
});
