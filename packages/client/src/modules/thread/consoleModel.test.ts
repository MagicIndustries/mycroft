import { describe, expect, it } from 'vitest';
import type { ThreadCard } from '@app/shared/thread/threadConsole.js';
import {
  arrangePins,
  caretAtEdge,
  completeName,
  listThreads,
  needsYou,
  orderThreads,
  step,
  targetOf,
  worthChecking,
} from './consoleModel.js';

const card = (id: number, title: string, state: ThreadCard['state'], activeAt: string) =>
  ({ id, title, state, activeAt: new Date(activeAt) }) as ThreadCard;

const threads = [
  card(1, 'Catalogue upkeep', 'idle', '2026-12-10'),
  card(2, 'News in the app', 'running', '2026-12-14'),
  card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
  card(4, 'News widgets', 'idle', '2026-12-13'),
];

describe('the console', () => {
  it('lists what needs the operator first, then by latest activity', () => {
    expect(orderThreads(threads).map((t) => t.id)).toEqual([3, 2, 4, 1]);
  });
  it('lists a split thread under its parent, and places the tree by its most pressing state', () => {
    const tree = [
      ...threads,
      { ...card(5, 'Match speed test', 'needs_you', '2026-12-11'), parent_id: 1 },
      { ...card(6, 'Orphan', 'idle', '2026-12-09'), parent_id: 99 },
    ] as ThreadCard[];
    expect(listThreads(tree).map((r) => [r.thread.id, r.depth, r.group])).toEqual([
      [3, 0, 'needs_you'],
      [1, 0, 'needs_you'],
      [5, 1, 'needs_you'],
      [2, 0, 'running'],
      [4, 0, 'idle'],
      [6, 0, 'idle'],
    ]);
  });
  it("lists pinned threads first, in the operator's order, with what split out of them", () => {
    const tree = [
      { ...card(1, 'Catalogue upkeep', 'idle', '2026-12-10'), pinOrder: 1 },
      card(2, 'News in the app', 'running', '2026-12-14'),
      card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
      { ...card(4, 'News widgets', 'done', '2026-12-13'), parent_id: 2, pinOrder: 0 },
      { ...card(5, 'Match speed test', 'idle', '2026-12-11'), parent_id: 1 },
    ] as ThreadCard[];
    expect(listThreads(tree).map((r) => [r.thread.id, r.depth, r.group])).toEqual([
      [4, 0, 'pinned'],
      [1, 0, 'pinned'],
      [5, 1, 'pinned'],
      [3, 0, 'needs_you'],
      [2, 0, 'running'],
    ]);
  });
  it('lists what waits on the operator, longest wait first, one line per thread', () => {
    const need = (reason: string, since: string) => ({
      reason,
      detail: null,
      since: new Date(since),
    });
    const waiting = [
      {
        ...card(1, 'Catalogue upkeep', 'needs_you', '2026-12-10'),
        needs: [need('Asked you a question', '2026-12-14')],
      },
      { ...card(2, 'News in the app', 'running', '2026-12-14'), needs: [] },
      {
        ...card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
        needs: [
          need('Its last turn failed', '2026-12-13'),
          need('Blocked until you allow something', '2026-12-11'),
        ],
      },
    ] as unknown as ThreadCard[];
    expect(needsYou(waiting).map((w) => [w.thread.id, w.reason])).toEqual([
      [3, 'Blocked until you allow something'],
      [1, 'Asked you a question'],
    ]);
  });
  it('moves a dragged thread among the pinned ones, or lets it go', () => {
    expect(arrangePins([1, 2, 3], 3, { pin: true, before: 1 })).toEqual([3, 1, 2]);
    expect(arrangePins([1, 2], 7, { pin: true, before: null })).toEqual([1, 2, 7]);
    expect(arrangePins([1, 2, 3], 2, { pin: false })).toEqual([1, 3]);
  });
  it('looks at a draft again only when it has changed enough', () => {
    expect(worthChecking('/note something to file away', undefined)).toBe(false);
    expect(worthChecking('test how fast matching is', undefined)).toBe(true);
    expect(worthChecking('test how fast matching is', 'test how fast matching')).toBe(false);
    expect(
      worthChecking('test how fast matching is on the new model', 'test how fast matching'),
    ).toBe(true);
    expect(worthChecking('something else', 'test how fast matching')).toBe(true);
  });
  it('steps through the list and stops at its ends', () => {
    expect(step([3, 2, 4, 1], null, 1)).toBe(3);
    expect(step([3, 2, 4, 1], null, -1)).toBe(1);
    expect(step([3, 2, 4, 1], 2, 1)).toBe(4);
    expect(step([3, 2, 4, 1], 1, 1)).toBe(1);
  });
  it('completes a name being typed after @', () => {
    expect(completeName('@cat', threads)).toBe('@catalogue-upkeep ');
    expect(completeName('@zzz', threads)).toBeNull();
    expect(completeName('@cat fix it', threads)).toBeNull();
  });
  it('aims the prompt at a thread only when exactly one is selected', () => {
    expect(targetOf([4])).toBe(4);
    expect(targetOf([])).toBeNull();
    expect(targetOf([4, 2])).toBeNull();
  });
  it('knows when the caret is on the first or last line', () => {
    expect(caretAtEdge('one\ntwo', 2, 'first')).toBe(true);
    expect(caretAtEdge('one\ntwo', 5, 'first')).toBe(false);
    expect(caretAtEdge('one\ntwo', 5, 'last')).toBe(true);
  });
});
