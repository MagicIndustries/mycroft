import { describe, expect, it } from 'vitest';
import {
  allFinished,
  blockedByFailure,
  planProblem,
  readySteps,
  type Step,
  stepPrompt,
} from './plan.js';

const d = (key: string, ...dependsOn: string[]) => ({
  key,
  title: key,
  ask: `do ${key}`,
  dependsOn,
});
const s = (key: string, state: Step['state'], ...dependsOn: string[]): Step => ({
  key,
  title: key,
  state,
  dependsOn,
  result: state === 'done' ? `${key} result` : null,
});

describe('planProblem', () => {
  it('accepts a plan with an order', () => {
    expect(planProblem([d('a'), d('b'), d('c', 'a', 'b')])).toBeNull();
  });
  it('refuses an empty plan, repeated keys, unknown and self dependencies', () => {
    expect(planProblem([])).toMatch(/at least one/);
    expect(planProblem([d('a'), d('a')])).toMatch(/Two steps/);
    expect(planProblem([d('a', 'x')])).toMatch(/"x", which is not a step/);
    expect(planProblem([d('a', 'a')])).toMatch(/itself/);
    expect(planProblem([d('a b')])).toMatch(/letters/);
  });
  it('refuses a circle, naming it', () => {
    expect(planProblem([d('a', 'c'), d('b', 'a'), d('c', 'b')])).toMatch(/a → c → b → a/);
  });
  it('lets an amendment depend on existing steps but not reuse their keys', () => {
    const existing = [s('a', 'done')];
    expect(planProblem([d('b', 'a')], existing)).toBeNull();
    expect(planProblem([d('a')], existing)).toMatch(/Two steps/);
  });
});

describe('readySteps', () => {
  it('starts steps with nothing outstanding', () => {
    const steps = [s('a', 'waiting'), s('b', 'waiting'), s('c', 'waiting', 'a', 'b')];
    expect(readySteps(steps).map((x) => x.key)).toEqual(['a', 'b']);
  });
  it('starts a step once every dependency is done or cancelled', () => {
    expect(readySteps([s('a', 'done'), s('b', 'started'), s('c', 'waiting', 'a', 'b')])).toEqual(
      [],
    );
    expect(
      readySteps([s('a', 'done'), s('b', 'cancelled'), s('c', 'waiting', 'a', 'b')]).map(
        (x) => x.key,
      ),
    ).toEqual(['c']);
  });
  it('never starts behind a failure', () => {
    expect(readySteps([s('a', 'failed'), s('b', 'waiting', 'a')])).toEqual([]);
  });
});

describe('finishing', () => {
  it('is finished when everything is done or cancelled', () => {
    expect(allFinished([s('a', 'done'), s('b', 'cancelled')])).toBe(true);
    expect(allFinished([s('a', 'done'), s('b', 'failed')])).toBe(false);
    expect(allFinished([])).toBe(false);
  });
  it('finds steps stuck behind a failure, however far back', () => {
    const steps = [
      s('a', 'failed'),
      s('b', 'waiting', 'a'),
      s('c', 'waiting', 'b'),
      s('d', 'waiting'),
    ];
    expect(blockedByFailure(steps).map((x) => x.key)).toEqual(['b', 'c']);
  });
});

describe('stepPrompt', () => {
  it('carries the results of the steps it depends on', () => {
    const text = stepPrompt('Build it.', [{ title: 'Research', result: 'Use blue.' }]);
    expect(text).toContain('Build it.');
    expect(text).toContain('### Research\nUse blue.');
  });
  it('is just the ask with nothing before it', () => {
    expect(stepPrompt('Build it.', [])).toBe('Build it.');
  });
});
