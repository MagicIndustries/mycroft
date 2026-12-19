import { describe, expect, it } from 'vitest';
import { backlogLine, capacityLines, placesFree } from './capacityLines.js';

const now = new Date('2026-12-20T00:00:00Z');

describe('capacityLines', () => {
  it('says the sessions, each account with a reading, and each node', () => {
    expect(
      capacityLines(
        {
          working: 2,
          limit: 6,
          quotas: [
            {
              account_id: 1,
              name: 'Max one',
              provider: 'anthropic',
              plan: null,
              windows: [
                {
                  period: 'five_hour',
                  usedPercent: 19,
                  resetsAt: new Date('2026-12-20T03:00:00Z'),
                  readAt: now,
                },
              ],
            },
            { account_id: 2, name: 'Never read', provider: 'anthropic', plan: null, windows: [] },
          ],
          nodes: [
            {
              machine_id: 1,
              name: 'ursa',
              cores: 16,
              loadPercent: 12,
              memoryTotalMb: 131072,
              memoryAvailableMb: 92751,
              sessionsWorking: 2,
              readAt: now,
            },
          ],
        },
        now,
      ),
    ).toEqual([
      '2 of 6 sessions working',
      'account Max one: 5h 19% of its limits used',
      'node ursa: load 12% · 91 of 128 GB free',
    ]);
  });
  it('says when nothing limits the sessions', () => {
    expect(capacityLines({ working: 1, limit: null, quotas: [], nodes: [] }, now)).toEqual([
      '1 sessions working; no limit on how many may',
    ]);
  });
});

describe('room and backlog', () => {
  it('says what holds a new session and what is waiting to be fed in', () => {
    expect(
      capacityLines(
        {
          working: 6,
          limit: 6,
          quotas: [],
          nodes: [],
          held: 'Waiting for room: 6 sessions are working and the limit "Sessions" is 6.',
          backlog: { notes: 3, queued: 1 },
        },
        now,
      ).slice(1),
    ).toEqual([
      'a new session would not start now: Waiting for room: 6 sessions are working and the limit "Sessions" is 6.',
      'kept and not yet acted on: 3 notes and 1 queued line',
    ]);
  });
  it('counts the places free', () => {
    expect(placesFree({ working: 2, limit: 6, held: null })).toBe(4);
    expect(placesFree({ working: 2, limit: null, held: null })).toBeNull();
    expect(placesFree({ working: 2, limit: 6, held: 'the node is busy' })).toBe(0);
  });
  it('has no backlog line when nothing is kept', () => {
    expect(backlogLine({ notes: 0, queued: 0 })).toBeNull();
    expect(backlogLine({ notes: 1, queued: 0 })).toBe('1 note');
  });
});
