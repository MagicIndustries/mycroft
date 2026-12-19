import { describe, expect, it } from 'vitest';
import { roomWords, shouldSayRoom } from './roomNotice.js';

const dayBegan = new Date('2026-12-20T09:00:00');
const facts = { places: 4, kept: '3 notes', lastSaidAt: null, dayBegan };

describe('shouldSayRoom', () => {
  it('says so when there is room and something is kept, and it has not been said', () => {
    expect(shouldSayRoom(facts)).toBe(true);
    expect(shouldSayRoom({ ...facts, places: null })).toBe(true);
  });
  it('stays quiet with no room, or with nothing kept', () => {
    expect(shouldSayRoom({ ...facts, places: 0 })).toBe(false);
    expect(shouldSayRoom({ ...facts, kept: null })).toBe(false);
  });
  it('says it at most once in the operator’s day', () => {
    expect(shouldSayRoom({ ...facts, lastSaidAt: new Date('2026-12-20T09:05:00') })).toBe(false);
    expect(shouldSayRoom({ ...facts, lastSaidAt: new Date('2026-12-19T15:00:00') })).toBe(true);
  });
});

describe('roomWords', () => {
  it('says the room, what is kept and the facts', () => {
    const words = roomWords(4, '3 notes and 1 queued line', ['0 of 6 sessions working']);
    expect(words).toContain(
      'There is room for 4 more sessions, and 3 notes and 1 queued line are kept',
    );
    expect(words).toContain('- 0 of 6 sessions working');
  });
  it('reads right for one of each', () => {
    expect(roomWords(1, '1 note', [])).toContain(
      'room for 1 more session, and 1 note is kept with nothing yet done with it.',
    );
  });
});
