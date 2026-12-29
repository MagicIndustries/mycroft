import { describe, expect, it } from 'vitest';
import { jobLeftRunning, listed, OWN_JOB_AFTER_MS, onOwnJob, onTurn } from './listed.js';

const bg = { sessionId: 's', kind: 'background' };

describe('listed', () => {
  it('reads a session that is not listed as gone', () => {
    expect(listed(undefined)).toBe('gone');
  });
  it('reads a background session listed without a process as gone', () => {
    // As seen: an idled-out session stays listed, "blocked", with no pid.
    expect(listed({ ...bg, state: 'blocked' })).toBe('gone');
  });
  it('reads what a running one is doing from its status', () => {
    expect(listed({ ...bg, pid: 1, status: 'busy', state: 'working' })).toBe('busy');
    expect(listed({ ...bg, pid: 1, status: 'idle', state: 'working' })).toBe('idle');
    expect(listed({ ...bg, pid: 1, status: 'waiting' })).toBe('waiting');
    expect(listed({ ...bg, pid: 1, state: 'blocked' })).toBe('waiting');
    // As seen: finished, with a process, status idle and state blocked.
    expect(listed({ ...bg, pid: 1, status: 'idle', state: 'blocked' })).toBe('idle');
  });
  it('does not guess at a running one it cannot read', () => {
    expect(listed({ ...bg, pid: 1 })).toBe('unknown');
  });
});

describe('onTurn', () => {
  it('takes busy as a turn under way', () => {
    expect(onTurn({ ...bg, pid: 1, status: 'busy' }, 'working')).toBe(true);
    // The record a moment behind a prompt just taken.
    expect(onTurn({ ...bg, pid: 1, status: 'busy' }, 'idle')).toBe(true);
    expect(onTurn({ ...bg, pid: 1, status: 'idle' }, 'idle')).toBe(false);
    expect(onTurn(undefined, 'working')).toBe(false);
  });
  it('does not take a finished turn kept busy by a background shell as one', () => {
    // As seen 2026-12-27 on thread 194: Stop heard, a shell still running.
    expect(onTurn({ ...bg, pid: 1, status: 'busy', state: 'blocked' }, 'idle')).toBe(false);
    expect(onTurn({ ...bg, pid: 1, status: 'busy', state: 'blocked' }, 'working')).toBe(true);
  });
});

describe('onOwnJob', () => {
  const busy = { sessionId: 's', kind: 'background', pid: 1, status: 'busy', state: 'working' };
  const now = new Date('2026-12-27T09:00:00Z').getTime();
  const idleFor = (ms: number) => ({ state: 'idle', since: new Date(now - ms) });

  it('takes a busy listing after a heard turn end for a job left running', () => {
    expect(onOwnJob(busy as never, idleFor(11 * 60_000), now)).toBe(true);
  });

  it('takes a record only a moment idle for one that has not caught up', () => {
    expect(onOwnJob(busy as never, idleFor(500), now)).toBe(false);
    expect(onOwnJob(busy as never, idleFor(OWN_JOB_AFTER_MS - 1), now)).toBe(false);
  });

  it('is false for a session at work or not busy', () => {
    expect(onOwnJob(busy as never, { state: 'working', since: new Date(0) }, now)).toBe(false);
    expect(onOwnJob({ ...busy, status: 'idle' } as never, idleFor(OWN_JOB_AFTER_MS), now)).toBe(
      false,
    );
    expect(onOwnJob(undefined, idleFor(OWN_JOB_AFTER_MS), now)).toBe(false);
  });
});

describe('jobLeftRunning', () => {
  const pre = (command: string, bg: boolean) => ({
    type: 'hook.PreToolUse',
    payload: { tool_input: { command, run_in_background: bg } },
  });
  it('finds a background command of the latest turn', () => {
    expect(
      jobLeftRunning([
        { type: 'hook.Stop', payload: {} },
        pre('grep x', false),
        pre('cd /w; gh run watch 52 --exit-status', true),
        { type: 'hook.UserPromptSubmit', payload: {} },
      ]),
    ).toEqual({ command: 'gh run watch 52 --exit-status' });
  });
  it('is none once a turn has started since', () => {
    expect(
      jobLeftRunning([
        { type: 'hook.Stop', payload: {} },
        { type: 'hook.UserPromptSubmit', payload: {} },
        pre('gh run watch 52', true),
      ]),
    ).toBeNull();
  });
});
