import { describe, expect, it } from 'vitest';
import { activityText, stepOf, type WorkerEvent } from './activity.js';

const now = new Date('2026-12-30T05:00:00Z');
const at = (minutes: number, type: string, payload: unknown): WorkerEvent => ({
  type,
  payload,
  createdAt: new Date(now.getTime() - minutes * 60_000),
});
const bash = (minutes: number, command: string) =>
  at(minutes, 'hook.PreToolUse', { tool_name: 'Bash', tool_input: { command } });

describe('stepOf', () => {
  it('names a tool with what it was used on', () => {
    expect(stepOf(bash(1, 'pnpm ops import run\n--target test'))).toBe(
      'Bash: pnpm ops import run --target test',
    );
    expect(
      stepOf(at(1, 'hook.PreToolUse', { tool_name: 'Edit', tool_input: { file_path: '/a/b.ts' } })),
    ).toBe('Edit: /a/b.ts');
  });
  it('prefers the description a command carries', () => {
    expect(
      stepOf(
        at(1, 'hook.PreToolUse', {
          tool_name: 'Bash',
          tool_input: { command: 'x', description: 'Back up Test' },
        }),
      ),
    ).toBe('Bash: Back up Test');
  });
  it('says nothing of events that are not steps', () => {
    expect(stepOf(at(1, 'hook.UserPromptSubmit', {}))).toBeNull();
  });
});

describe('activityText', () => {
  it('is null with nothing recorded', () => {
    expect(activityText([], now)).toBeNull();
  });
  it('says the worker is active and lists its latest steps, newest first', () => {
    const text = activityText([bash(1, 'tail import.log'), bash(4, 'pnpm ops deploy test')], now);
    expect(text).toContain('is active, last step 60 seconds ago');
    expect(text?.indexOf('tail import.log')).toBeLessThan(text?.indexOf('pnpm ops deploy') ?? 0);
  });
  it('says when the last step is long past, without calling it stopped', () => {
    const text = activityText([bash(40, 'pnpm ops import run')], now);
    expect(text).toContain('last recorded step was 40 minutes ago');
    expect(text).toContain('records nothing while it runs');
  });
});
