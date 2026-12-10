import { describe, expect, it } from 'vitest';
import { fieldErrorFor, firstError, isLongTextName, slugSource } from './formEngine.js';

describe('form engine', () => {
  it('normalizes error shapes', () => {
    expect(firstError(['plain'])).toBe('plain');
    expect(firstError([{ message: 'issue' }])).toBe('issue');
    expect(firstError([])).toBeUndefined();
    expect(firstError(undefined)).toBeUndefined();
  });

  it('local beats server; edits clear server errors', () => {
    expect(fieldErrorFor('local', 'server', false)).toBe('local');
    expect(fieldErrorFor(undefined, 'server', false)).toBe('server');
    expect(fieldErrorFor(undefined, 'server', true)).toBeUndefined();
  });

  it('long-text and slug-source heuristics', () => {
    expect(isLongTextName('body')).toBe(true);
    expect(isLongTextName('title')).toBe(false);
    expect(slugSource(['title', 'slug'])).toBe('title');
    expect(slugSource(['name'])).toBe('name');
    expect(slugSource(['id'])).toBeUndefined();
  });
});
