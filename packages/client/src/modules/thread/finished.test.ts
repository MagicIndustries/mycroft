import { describe, expect, it } from 'vitest';
import { turnsEnded } from './finished.js';

const t = (id: number, state: string) => ({ id, state, title: `thread ${id}` });

describe('turnsEnded', () => {
  it('finds the threads that were running and have stopped', () => {
    const before = new Map([
      [1, 'running'],
      [2, 'running'],
      [3, 'running'],
      [4, 'idle'],
    ]);
    const now = [t(1, 'idle'), t(2, 'needs_you'), t(3, 'done'), t(4, 'idle')];
    expect(turnsEnded(before, now).map((x) => x.id)).toEqual([1, 2, 3]);
  });

  it('does not count a thread that is still running, or waiting on another', () => {
    const before = new Map([
      [1, 'running'],
      [2, 'running'],
    ]);
    expect(turnsEnded(before, [t(1, 'running'), t(2, 'waiting')])).toEqual([]);
  });

  it('does not count a thread that was not running, or was not there', () => {
    const before = new Map([[1, 'unstarted']]);
    expect(turnsEnded(before, [t(1, 'idle'), t(2, 'idle')])).toEqual([]);
  });
});
