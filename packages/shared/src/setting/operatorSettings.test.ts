import { describe, expect, it } from 'vitest';
import { dayStart, OPERATOR_SETTING_DEFAULTS, readOperatorSettings } from './operatorSettings.js';

describe('dayStart', () => {
  const zone = 'Australia/Melbourne'; // UTC+11 in December

  it('is the start time earlier today once that time has passed', () => {
    const now = new Date('2026-12-11T02:30:45.500Z'); // 13:30:45 in Melbourne
    expect(dayStart(now, { dayStartsAt: '06:00', timeZone: zone }).toISOString()).toBe(
      '2026-12-10T19:00:00.000Z',
    );
  });

  it('is yesterday’s start time before that time has come', () => {
    const now = new Date('2026-12-10T15:00:00.000Z'); // 02:00 on the 11th in Melbourne
    expect(dayStart(now, { dayStartsAt: '06:00', timeZone: zone }).toISOString()).toBe(
      '2026-12-09T19:00:00.000Z',
    );
  });

  it('is midnight in the zone for a day that starts at 00:00', () => {
    const now = new Date('2026-12-11T02:30:00.000Z');
    expect(dayStart(now, { dayStartsAt: '00:00', timeZone: zone }).toISOString()).toBe(
      '2026-12-10T13:00:00.000Z',
    );
  });

  it('is now, exactly at the start of day', () => {
    const now = new Date('2026-12-10T19:00:00.000Z');
    expect(dayStart(now, { dayStartsAt: '06:00', timeZone: zone })).toEqual(now);
  });
});

describe('readOperatorSettings', () => {
  it('gives the defaults when nothing is stored', () => {
    expect(readOperatorSettings({})).toEqual(OPERATOR_SETTING_DEFAULTS);
  });

  it('reads what is stored and falls back for anything unreadable', () => {
    expect(
      readOperatorSettings({
        'day.startsAt': '06:30',
        'day.timeZone': 'Not/AZone',
        'board.density': 'compact',
        'threads.showMycroft': 'yes',
      }),
    ).toEqual({
      dayStartsAt: '06:30',
      timeZone: null,
      density: 'compact',
      showMycroftThreads: false,
      threadDepth: 'threads',
      threadGrouping: 'project',
    });
  });
});
