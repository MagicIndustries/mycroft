import { describe, expect, it } from 'vitest';
import { awaitsFirstPrompt, FIRST_PROMPT_WAIT_MS } from './firstPrompt.js';

describe('awaitsFirstPrompt', () => {
  it('is true just after a start', () => {
    expect(awaitsFirstPrompt(1000, 2000)).toBe(true);
  });
  it('is false once the prompt was taken, or for a session not started here', () => {
    expect(awaitsFirstPrompt(undefined, 2000)).toBe(false);
  });
  it('gives up after the wait, so a start that died does not hold mail for ever', () => {
    expect(awaitsFirstPrompt(1000, 1000 + FIRST_PROMPT_WAIT_MS)).toBe(false);
  });
});
