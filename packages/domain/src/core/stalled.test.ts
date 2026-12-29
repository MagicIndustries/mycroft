import { describe, expect, it } from 'vitest';
import { afterDeath, isStalled, type StalledFacts, stalledItems } from './stalled.js';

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
