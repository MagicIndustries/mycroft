import { describe, it, expect } from 'vitest';
import { toggleId, toggleAll, allSelected, matchesFilter } from './selection.js';

describe('toggleId', () => {
  it('adds an unselected id and removes a selected one', () => {
    expect([...toggleId(new Set(), 3)]).toEqual([3]);
    expect([...toggleId(new Set([3, 4]), 3)]).toEqual([4]);
  });
  it('never mutates the input set', () => {
    const original = new Set([1]);
    toggleId(original, 2);
    expect([...original]).toEqual([1]);
  });
});

describe('toggleAll / allSelected', () => {
  const visible = [1, 2, 3];
  it('selects every visible row when not all are selected', () => {
    expect([...toggleAll(new Set([1]), visible)].sort()).toEqual([1, 2, 3]);
  });
  it('clears the visible rows when all are already selected', () => {
    expect([...toggleAll(new Set([1, 2, 3]), visible)]).toEqual([]);
  });
  it('preserves selections outside the visible set', () => {
    expect([...toggleAll(new Set([1, 2, 3, 9]), visible)]).toEqual([9]);
  });
  it('allSelected is false for an empty page', () => {
    expect(allSelected(new Set(), [])).toBe(false);
  });
});

describe('matchesFilter', () => {
  it('matches case-insensitively across any cell', () => {
    expect(matchesFilter(['Alice', 'admin'], 'ali')).toBe(true);
    expect(matchesFilter(['Alice', 'admin'], 'ADMIN')).toBe(true);
    expect(matchesFilter(['Alice', 'admin'], 'bob')).toBe(false);
  });
  it('an empty term matches everything', () => {
    expect(matchesFilter(['anything'], '   ')).toBe(true);
  });
});
