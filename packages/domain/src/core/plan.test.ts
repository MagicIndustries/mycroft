import { describe, expect, it } from 'vitest';
import {
  dependents,
  keyNamed,
  PLAN_CHOICES,
  pieceOf,
  planLine,
  planTroubleHappened,
  planTroubleQuestion,
  stepKey,
  stepNumber,
  stepStateOf,
  troubledSteps,
} from './plan.js';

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

describe('a step that failed or was set aside', () => {
  const steps = [
    { key: 's1', title: 'One', state: 'done', dependsOn: [] },
    { key: 's2', title: 'Two', state: 'failed', dependsOn: ['s1'] },
    { key: 's3', title: 'Three', state: 'waiting', dependsOn: ['s2'] },
    { key: 's4', title: 'Four', state: 'waiting', dependsOn: ['s3'] },
    { key: 's5', title: 'Five', state: 'started', dependsOn: [] },
    { key: 's6', title: 'Six', state: 'cancelled', dependsOn: ['s2'] },
  ];

  it('finds the steps that stop the plan: failed, or set aside and not dropped', () => {
    expect(troubledSteps(steps).map((s) => s.key)).toEqual(['s2']);
    expect(
      troubledSteps([{ ...steps[4], state: 'set_aside' } as (typeof steps)[number]]),
    ).toHaveLength(1);
    expect(troubledSteps(steps.filter((s) => s.key !== 's2'))).toEqual([]);
  });

  it('finds what cannot be done without it, however far on, leaving out what is dropped', () => {
    expect(dependents('s2', steps).map((s) => s.key)).toEqual(['s3', 's4']);
    expect(dependents('s5', steps)).toEqual([]);
  });

  it('asks with exactly three choices, in order', () => {
    expect(PLAN_CHOICES.map((c) => c.choice)).toEqual(['retry_step', 'drop_step', 'stop_plan']);
  });

  it('tells the model what failed, why, and what waits on it', () => {
    const [failed, ...rest] = [steps[1], steps[2], steps[3]] as (typeof steps)[number][];
    const text = planTroubleHappened(
      failed as (typeof steps)[number],
      'It could not find the file.',
      rest,
    );
    expect(text).toContain('s2, "Two"');
    expect(text).toContain('It could not find the file.');
    expect(text).toContain('"Three", "Four"');
    expect(planTroubleQuestion(failed as (typeof steps)[number], rest)).toBe(
      'The step "Two" of the plan failed, and "Three", "Four" cannot be done without it. What do you want done?',
    );
  });
});
