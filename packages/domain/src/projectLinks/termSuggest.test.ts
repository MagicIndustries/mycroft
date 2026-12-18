import { describe, expect, it } from 'vitest';
import { readTerms } from './termSuggest.js';

describe("reading the term proposer's answer", () => {
  it('takes up to three short phrases as typed', () => {
    expect(readTerms({ terms: [' brick room ', 'shelf editor', 'a', 'b'] })).toEqual([
      'brick room',
      'shelf editor',
      'a',
    ]);
  });
  it('takes nothing from an answer it cannot read', () => {
    expect(readTerms(null)).toEqual([]);
    expect(readTerms({ terms: 'brick room' })).toEqual([]);
    expect(readTerms({ terms: [3, '', 'x'.repeat(61)] })).toEqual([]);
  });
});
