import { describe, expect, it } from 'vitest';
import { withTyped } from './typed.js';

describe('withTyped', () => {
  it('adds a line, trimmed, at the end', () => {
    expect(withTyped(['one'], '  /pin  ')).toEqual(['one', '/pin']);
  });

  it('does not add the same line twice running, or an empty one', () => {
    expect(withTyped(['one'], 'one')).toEqual(['one']);
    expect(withTyped(['one'], '   ')).toEqual(['one']);
    expect(withTyped(['one', 'two'], 'one')).toEqual(['one', 'two', 'one']);
  });
});
