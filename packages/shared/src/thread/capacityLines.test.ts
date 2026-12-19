import { describe, expect, it } from 'vitest';
import { capacityLines } from './capacityLines.js';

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
