import { describe, expect, it } from 'vitest';
import {
  fromDateInput,
  jsonTextFromValue,
  normalizeOptions,
  numberFromInput,
  slugify,
  toDateInput,
  valueFromJsonText,
} from './fieldGlue.js';

describe('field glue', () => {
  it('slugifies titles', () => {
    expect(slugify('My Probe Post: Hello, World!')).toBe('my-probe-post-hello-world');
    expect(slugify('  --Weird--  ')).toBe('weird');
  });

  it('numbers never become NaN', () => {
    expect(numberFromInput('42')).toBe(42);
    expect(numberFromInput('')).toBeNull();
    expect(numberFromInput('nope')).toBeNull();
  });

  it('dates round-trip through input values (local)', () => {
    const d = new Date(2026, 6, 18, 14, 30);
    expect(toDateInput(d, 'date')).toBe('2026-07-18');
    expect(toDateInput(d, 'datetime')).toBe('2026-07-18T14:30');
    expect(fromDateInput('2026-07-18T14:30')?.getHours()).toBe(14);
    expect(fromDateInput('')).toBeNull();
    expect(toDateInput(null, 'date')).toBe('');
  });

  it('normalizes option shorthand', () => {
    expect(normalizeOptions(['draft', { value: 'x', label: 'X!' }])).toEqual([
      { value: 'draft', label: 'draft' },
      { value: 'x', label: 'X!' },
    ]);
  });

  it('pretty-prints a json value to text, and empty/undefined to the empty string', () => {
    expect(jsonTextFromValue({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(jsonTextFromValue(undefined)).toBe('');
    expect(jsonTextFromValue(null)).toBe('');
  });

  it('parses json text back to a value, treating blank text as undefined', () => {
    expect(valueFromJsonText('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(valueFromJsonText('  ')).toEqual({ ok: true, value: undefined });
    expect(valueFromJsonText('{not json')).toEqual({ ok: false });
  });
});
