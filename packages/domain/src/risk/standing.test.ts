import { describe, expect, it } from 'vitest';
import { readStanding, STANDING_KEY } from './standing.js';

const now = new Date('2026-12-29T02:00:00Z');
const at = (value: unknown) => readStanding({ [STANDING_KEY]: value }, now);

describe('readStanding', () => {
  it('is in force before its end', () => {
    expect(at({ until: '2027-01-05T00:00:00+11:00', terms: 'Allow merges.' })).toEqual({
      until: '2027-01-05T00:00:00+11:00',
      terms: 'Allow merges.',
    });
  });
  it('is gone once its end has passed', () => {
    expect(at({ until: '2026-12-29T01:59:59Z', terms: 'Allow merges.' })).toBeNull();
  });
  it('is nothing when unset, empty or unreadable', () => {
    expect(readStanding({}, now)).toBeNull();
    expect(at({ until: '2027-01-05', terms: '  ' })).toBeNull();
    expect(at({ until: 'soon', terms: 'Allow merges.' })).toBeNull();
    expect(at('yes')).toBeNull();
  });
});
