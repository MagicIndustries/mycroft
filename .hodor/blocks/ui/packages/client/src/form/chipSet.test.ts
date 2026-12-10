import { describe, expect, it } from 'vitest';
import { explodeChips, mergeChips } from './chipSet.js';

describe('explodeChips', () => {
  it('splits on commas, whitespace, and newlines, dropping empties', () => {
    expect(explodeChips('a, b  c\nd,,')).toEqual(['a', 'b', 'c', 'd']);
    expect(explodeChips('   ')).toEqual([]);
  });
});

describe('mergeChips', () => {
  it('appends trimmed chips, deduping case-insensitively (existing casing wins)', () => {
    const { chips, rejected } = mergeChips(['Lego'], [' lego ', 'brick', 'BRICK']);
    expect(chips).toEqual(['Lego', 'brick']);
    expect(rejected).toEqual([]);
  });

  it('routes validator refusals to rejected with the reason', () => {
    const validate = (chip: string) => (chip.includes('@') ? undefined : 'not an email');
    const { chips, rejected } = mergeChips([], ['a@b.co', 'nope'], validate);
    expect(chips).toEqual(['a@b.co']);
    expect(rejected).toEqual([{ chip: 'nope', reason: 'not an email' }]);
  });

  it('never validates duplicates or empties, and never mutates the input', () => {
    const existing = ['a'];
    const calls: string[] = [];
    const { chips } = mergeChips(existing, ['a', '', ' '], (chip) => {
      calls.push(chip);
      return undefined;
    });
    expect(chips).toEqual(['a']);
    expect(calls).toEqual([]);
    expect(existing).toEqual(['a']);
  });
});
