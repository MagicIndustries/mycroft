import { describe, expect, it } from 'vitest';
import type { ThreadCard } from '@app/shared/thread/threadConsole.js';
import { caretAtEdge, completeName, orderThreads, step, targetOf } from './consoleModel.js';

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
