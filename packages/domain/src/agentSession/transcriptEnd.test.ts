import { describe, expect, it } from 'vitest';
import { turnEnd } from './transcriptEnd.js';

const said = (id: string, stop: string | null, content: unknown, extra = {}) =>
  JSON.stringify({ type: 'assistant', message: { id, stop_reason: stop, content }, ...extra });
const text = (words: string) => [{ type: 'text', text: words }];
const call = [{ type: 'tool_use', name: 'Bash' }];
const result = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result' }] } });
const after = [JSON.stringify({ type: 'system', subtype: 'turn_duration' }), '', 'not json'];

describe('turnEnd', () => {
  it('reads the closing words of a turn that ran to its end', () => {
    const lines = [said('a', 'tool_use', call), result, said('b', 'end_turn', text('All done.'))];
    expect(turnEnd([...lines, ...after])).toEqual({ ended: true, said: 'All done.' });
  });
  it('joins a closing message written over several lines', () => {
    const lines = [said('b', null, text('One. ')), said('b', 'end_turn', text('Two.'))];
    expect(turnEnd(lines)).toEqual({ ended: true, said: 'One. Two.' });
  });
  it('does not take an earlier message for the end of a turn still going', () => {
    const lines = [said('a', 'end_turn', text('First turn.')), result, said('b', 'tool_use', call)];
    expect(turnEnd(lines)).toEqual({ ended: false, said: null });
    expect(turnEnd([...lines, result])).toEqual({ ended: false, said: null });
  });
  it("leaves out a helper's lines and Claude Code's own messages", () => {
    const helper = said('h', 'end_turn', text('Helper done.'), { isSidechain: true });
    expect(turnEnd([said('a', 'tool_use', call), helper])).toEqual({ ended: false, said: null });
    const own = JSON.stringify({
      type: 'assistant',
      message: { id: 's', model: '<synthetic>', stop_reason: 'end_turn', content: text('x') },
    });
    expect(turnEnd([own])).toEqual({ ended: false, said: null });
  });
  it('says nothing ended when there is nothing to read', () => {
    expect(turnEnd([])).toEqual({ ended: false, said: null });
  });
});
