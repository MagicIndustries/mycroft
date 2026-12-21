import { describe, expect, it } from 'vitest';
import { contextOf, sumUsage, transcriptFolder } from './transcriptUsage.js';

const line = (id: string, usage: Record<string, number>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type: 'assistant', requestId: `r-${id}`, message: { id, usage }, ...extra });

describe('sumUsage', () => {
  it('counts each model message once', () => {
    const usage = {
      input_tokens: 3,
      cache_creation_input_tokens: 100,
      cache_read_input_tokens: 1000,
      output_tokens: 20,
    };
    const lines = [line('a', usage), line('a', usage), line('b', usage), 'not json "usage"', ''];
    expect(sumUsage(lines)).toEqual({
      input: 6,
      cacheWrite: 200,
      cacheRead: 2000,
      output: 40,
      calls: 2,
    });
  });
  it('leaves out lines that are not the model speaking', () => {
    const synthetic = JSON.stringify({
      type: 'assistant',
      message: { id: 'x', model: '<synthetic>', usage: { output_tokens: 9 } },
    });
    const user = JSON.stringify({ type: 'user', message: { usage: { output_tokens: 9 } } });
    expect(sumUsage([synthetic, user]).calls).toBe(0);
  });
});

describe('contextOf', () => {
  it('reads the first and newest call, each as all it read', () => {
    const lines = [
      line('a', { input_tokens: 5, cache_creation_input_tokens: 40_000, output_tokens: 9 }),
      line('a', { input_tokens: 5, cache_creation_input_tokens: 40_000, output_tokens: 9 }),
      JSON.stringify({ type: 'user', message: { content: 'go on' } }),
      line('b', {
        input_tokens: 2,
        cache_creation_input_tokens: 1_000,
        cache_read_input_tokens: 40_005,
      }),
    ];
    expect(contextOf(lines)).toEqual({ first: 40_005, last: 41_007 });
  });
  it('is zero with no calls', () => {
    expect(contextOf(['', 'x "usage"'])).toEqual({ first: 0, last: 0 });
  });
});

describe('transcriptFolder', () => {
  it('names the folder the way Claude Code does', () => {
    expect(transcriptFolder('/Users/x/.mycroft/workspaces/t1')).toMatch(
      /\.claude\/projects\/-Users-x--mycroft-workspaces-t1$/,
    );
  });
});
