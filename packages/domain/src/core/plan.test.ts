import { describe, expect, it } from 'vitest';
import { keyNamed, pieceOf, planLine, stepKey, stepNumber, stepStateOf } from './plan.js';

describe('step keys', () => {
  it('numbers steps from 1 and reads the number back', () => {
    expect(stepKey(3)).toBe('s3');
    expect(stepNumber('s3')).toBe(3);
    expect(stepNumber('research-styles')).toBe(0);
  });

  it('finds a step by its key, its number or its title', () => {
    const steps = [
      { key: 's1', title: 'Write the notes' },
      { key: 's2', title: 'Add the header' },
    ];
    expect(keyNamed('s2', steps)).toBe('s2');
    expect(keyNamed('S2', steps)).toBe('s2');
    expect(keyNamed('2', steps)).toBe('s2');
    expect(keyNamed('step 1', steps)).toBe('s1');
    expect(keyNamed('add the header', steps)).toBe('s2');
    expect(keyNamed('s9', steps)).toBeNull();
  });
});

describe('pieceOf', () => {
  it('is the newest piece that was not set aside', () => {
    expect(
      pieceOf([
        { id: 1, state: 'set_aside' },
        { id: 2, state: 'working' },
      ])?.id,
    ).toBe(2);
    // The newest was set aside by an undo: the one brought back stands.
    expect(
      pieceOf([
        { id: 1, state: 'waiting' },
        { id: 2, state: 'set_aside' },
      ])?.id,
    ).toBe(1);
    expect(pieceOf([{ id: 1, state: 'set_aside' }])?.id).toBe(1);
    expect(pieceOf([])).toBeNull();
  });
});

describe('stepStateOf', () => {
  it('makes a step stand as its piece does', () => {
    expect(stepStateOf('waiting')).toBe('waiting');
    expect(stepStateOf('held')).toBe('waiting');
    expect(stepStateOf('working')).toBe('started');
    expect(stepStateOf('done')).toBe('done');
    expect(stepStateOf('problem')).toBe('failed');
    expect(stepStateOf('needs_operator')).toBe('held');
    expect(stepStateOf('set_aside')).toBe('set_aside');
  });
});

describe('planLine', () => {
  it('says a step in one line of the record', () => {
    expect(
      planLine({
        key: 's2',
        title: 'Add the header',
        state: 'waiting',
        dependsOn: ['s1'],
        repos: ['hub'],
        work: null,
      }),
    ).toBe('- s2 [waiting] Add the header (after s1; in hub)');
    expect(
      planLine({
        key: 's1',
        title: 'Write notes',
        state: 'started',
        dependsOn: [],
        repos: [],
        work: 12,
      }),
    ).toBe('- s1 [started] Write notes (scratch) → work item #12');
  });
});
