import { describe, expect, it } from 'vitest';
import {
  afterDeath,
  isStalled,
  type StalledFacts,
  stalledItems,
  type UndeliveredFacts,
  undeliveredRepos,
} from './stalled.js';

const facts = (over: Partial<StalledFacts>): StalledFacts => ({
  closed: false,
  openQuestion: false,
  noRoom: false,
  items: [],
  ...over,
});
const item = (id: number, state: string, workerAlive = false, starting = false) => ({
  id,
  state,
  workerAlive,
  starting,
});

describe('stalledItems', () => {
  it('is not stalled with nothing to do', () => {
    expect(isStalled(facts({}))).toBe(false);
    expect(isStalled(facts({ items: [item(1, 'done'), item(2, 'set_aside')] }))).toBe(false);
  });

  it('is not stalled while a worker is doing the work', () => {
    expect(isStalled(facts({ items: [item(1, 'working', true)] }))).toBe(false);
  });

  it('is stalled when work is recorded as under way and its worker is gone', () => {
    expect(stalledItems(facts({ items: [item(1, 'working', false)] }))).toEqual([
      { id: 1, why: 'dead' },
    ]);
  });

  it('is stalled when work waits with room to start and nothing starting it', () => {
    expect(stalledItems(facts({ items: [item(1, 'waiting')] }))).toEqual([
      { id: 1, why: 'unstarted' },
    ]);
  });

  it('is not stalled when work waits for room', () => {
    expect(isStalled(facts({ noRoom: true, items: [item(1, 'waiting')] }))).toBe(false);
  });

  it('still finds a dead worker when there is no room', () => {
    expect(
      stalledItems(facts({ noRoom: true, items: [item(1, 'waiting'), item(2, 'working')] })),
    ).toEqual([{ id: 2, why: 'dead' }]);
  });

  it('is not stalled while a start is in hand', () => {
    expect(isStalled(facts({ items: [item(1, 'waiting', false, true)] }))).toBe(false);
    expect(isStalled(facts({ items: [item(1, 'working', false, true)] }))).toBe(false);
  });

  it('is not stalled when the operator held it, or it stopped on a question or a problem', () => {
    expect(
      isStalled(facts({ items: [item(1, 'held'), item(2, 'needs_operator'), item(3, 'problem')] })),
    ).toBe(false);
  });

  it('is not stalled while a question waits on the operator, or once closed', () => {
    expect(isStalled(facts({ openQuestion: true, items: [item(1, 'working')] }))).toBe(false);
    expect(isStalled(facts({ closed: true, items: [item(1, 'working')] }))).toBe(false);
  });

  it('names every stalled item, oldest first', () => {
    expect(
      stalledItems(
        facts({ items: [item(1, 'working'), item(2, 'working', true), item(3, 'waiting')] }),
      ),
    ).toEqual([
      { id: 1, why: 'dead' },
      { id: 3, why: 'unstarted' },
    ]);
  });
});

describe('afterDeath', () => {
  it('starts a dead piece of work again once, then calls it a problem', () => {
    expect(afterDeath(0)).toBe('restart');
    expect(afterDeath(1)).toBe('problem');
    expect(afterDeath(2)).toBe('problem');
  });
});

describe('undeliveredRepos', () => {
  const of = (over: Partial<UndeliveredFacts>): UndeliveredFacts => ({
    closed: false,
    looking: false,
    repos: [],
    ...over,
  });

  it('finds finished work that has no delivery at all', () => {
    expect(
      undeliveredRepos(
        of({ repos: [{ repo: 'core', undelivered: true, stage: null, atRest: true }] }),
      ),
    ).toEqual(['core']);
  });

  it('finds the second repo of a thread whose first repo is delivered', () => {
    // One delivery for each repo the thread changed: the first being
    // delivered says nothing for the second, whose work nobody holds.
    expect(
      undeliveredRepos(
        of({
          repos: [
            { repo: 'core', undelivered: false, stage: 'delivered', atRest: true },
            { repo: 'app', undelivered: true, stage: null, atRest: true },
          ],
        }),
      ),
    ).toEqual(['app']);
    expect(
      undeliveredRepos(
        of({
          repos: [
            { repo: 'core', undelivered: true, stage: null, atRest: true },
            { repo: 'app', undelivered: true, stage: null, atRest: true },
          ],
        }),
      ),
    ).toEqual(['core', 'app']);
  });

  it('leaves work that something already holds', () => {
    const repos = (stage: string, atRest = true) => [
      { repo: 'core', undelivered: true, stage, atRest },
    ];
    // The delivery watch looks again at a branch that waits on CI.
    expect(undeliveredRepos(of({ repos: repos('pushed') }))).toEqual([]);
    expect(undeliveredRepos(of({ repos: repos('checks_running') }))).toEqual([]);
    // The operator has been asked, or left it as it is.
    expect(undeliveredRepos(of({ repos: repos('stuck') }))).toEqual([]);
    // A piece of work is at the repo, or the gate is looking right now.
    expect(undeliveredRepos(of({ repos: repos('built', false) }))).toEqual([]);
    expect(undeliveredRepos(of({ looking: true, repos: repos('built') }))).toEqual([]);
    expect(undeliveredRepos(of({ closed: true, repos: repos('built') }))).toEqual([]);
  });

  it('takes up work whose delivery stopped part way with nobody at it', () => {
    // A review cut off by a restart, a fix that finished or died: nothing
    // would look again by itself.
    for (const stage of ['built', 'reviewing', 'checks_failed', 'review_failed'])
      expect(
        undeliveredRepos(of({ repos: [{ repo: 'core', undelivered: true, stage, atRest: true }] })),
      ).toEqual(['core']);
    // Delivered, then worked on again: the new commits are not delivered.
    expect(
      undeliveredRepos(
        of({ repos: [{ repo: 'core', undelivered: true, stage: 'delivered', atRest: true }] }),
      ),
    ).toEqual(['core']);
  });
});
