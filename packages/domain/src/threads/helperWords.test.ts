import { describe, expect, it } from 'vitest';
import { helperWords } from './helperWords.js';

const line = (value: unknown) => JSON.stringify(value);

describe('helperWords', () => {
  it('takes what the helper said, with when, and leaves out its tool calls and what it was sent', () => {
    const record = [
      line({
        type: 'user',
        timestamp: '2026-12-15T07:09:34.769Z',
        message: { content: 'the task' },
      }),
      line({ type: 'attachment', timestamp: '2026-12-15T07:09:34.808Z' }),
      line({
        type: 'assistant',
        uuid: 'u1',
        timestamp: '2026-12-15T07:09:40.000Z',
        message: {
          content: [
            { type: 'text', text: 'Looking at the two files.' },
            { type: 'tool_use', name: 'Read', input: {} },
          ],
        },
      }),
      line({
        type: 'assistant',
        uuid: 'u2',
        timestamp: '2026-12-15T07:09:50.000Z',
        message: { content: [{ type: 'tool_use', name: 'Grep', input: {} }] },
      }),
      line({
        type: 'assistant',
        uuid: 'u3',
        timestamp: '2026-12-15T07:10:00.000Z',
        message: { content: [{ type: 'text', text: 'Both use the old name.' }] },
      }),
    ].join('\n');
    expect(helperWords(record)).toEqual([
      { key: 'wu1', at: new Date('2026-12-15T07:09:40.000Z'), text: 'Looking at the two files.' },
      { key: 'wu3', at: new Date('2026-12-15T07:10:00.000Z'), text: 'Both use the old name.' },
    ]);
  });
  it('passes over a line it cannot read', () => {
    expect(helperWords('{"type":"assistant","timest\n')).toEqual([]);
  });
});
