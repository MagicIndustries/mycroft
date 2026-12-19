import { describe, expect, it } from 'vitest';
import { isAtBottom } from './scrollFollow.js';

describe('isAtBottom', () => {
  it('is true scrolled all the way down, allowing for a fraction of a pixel', () => {
    expect(isAtBottom(1000, 600, 400)).toBe(true);
    expect(isAtBottom(1000, 598.6, 400)).toBe(true);
  });
  it('is false once scrolled up at all', () => {
    expect(isAtBottom(1000, 590, 400)).toBe(false);
    expect(isAtBottom(1000, 0, 400)).toBe(false);
  });
  it('is true when everything fits without scrolling', () => {
    expect(isAtBottom(300, 0, 400)).toBe(true);
  });
});
