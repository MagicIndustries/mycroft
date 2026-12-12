import { describe, expect, it } from 'vitest';
import { openingPrompt, workerTitle } from './wording.js';

describe('workerTitle', () => {
  it('names the session after the project and the request', () => {
    expect(workerTitle('hodor', 12)).toBe('hodor-request-12');
    expect(workerTitle('Magic Industries site', 3)).toBe('Magic-Industries-site-request-3');
  });
});

describe('openingPrompt', () => {
  const request = { id: 7, title: 'Add a retire action', body: 'The generator should emit it.' };
  it('says who asked, what is wanted, and how to hand the result back', () => {
    const text = openingPrompt(request, 'core-a1b2');
    expect(text).toContain('work request #7');
    expect(text).toContain('the session "core-a1b2"');
    expect(text).toContain('Add a retire action');
    expect(text).toContain('finish_work tool with id 7');
  });
  it('names the operator when no session asked', () => {
    expect(openingPrompt(request, null)).toContain('by the operator');
  });
});
