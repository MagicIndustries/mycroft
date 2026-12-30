import { describe, expect, it } from 'vitest';
import { asTyped, parseLine } from './line.js';

describe('a line typed at the prompt', () => {
  it('is a prompt when it has no prefix', () => {
    expect(parseLine('  add news to the app ')).toEqual({
      do: 'prompt',
      text: 'add news to the app',
      to: null,
      fresh: false,
    });
  });
  it('files a note and queues a later without starting anything', () => {
    expect(parseLine('/note deep links need testing on iOS')).toMatchObject({ do: 'note' });
    expect(parseLine('/later tidy the catalogue')).toMatchObject({
      do: 'later',
      text: 'tidy the catalogue',
    });
  });
  it('starts a new thread with /new even when one is in focus', () => {
    expect(parseLine('/new widgets')).toMatchObject({ do: 'prompt', fresh: true });
  });
  it('addresses a thread by name, and focuses it when nothing follows', () => {
    expect(parseLine('@news /note check the feed')).toMatchObject({ do: 'note', to: 'news' });
    expect(parseLine('@news')).toEqual({ do: 'focus', to: 'news' });
  });
  it('leaves a slash word it does not know to the session', () => {
    expect(parseLine('/code-review the branch')).toMatchObject({
      do: 'prompt',
      text: '/code-review the branch',
    });
  });
  it('refuses a command that needs text and has none', () => {
    expect(parseLine('/project')).toMatchObject({ do: 'error' });
  });
  it('puts an entry back as it was typed', () => {
    expect(asTyped('later', 'x')).toBe('/later x');
    expect(asTyped('prompt', 'x')).toBe('x');
  });
  it('splits a thread out, or changes how a split thread stands to its parent', () => {
    expect(parseLine('/split time the matcher')).toEqual({
      do: 'split',
      text: 'time the matcher',
      to: null,
      relation: 'blocking',
    });
    expect(parseLine('@data /aside side bars for the registry')).toMatchObject({
      do: 'split',
      to: 'data',
      relation: 'aside',
    });
    expect(parseLine('/aside')).toEqual({ do: 'relate', to: null, relation: 'aside' });
  });
  it('closes a thread, regardless when told so', () => {
    expect(parseLine('/done')).toEqual({ do: 'done', to: null, anyway: false });
    expect(parseLine('/done anyway')).toEqual({ do: 'done', to: null, anyway: true });
    expect(parseLine('/close')).toEqual({ do: 'close', to: null });
    expect(parseLine('@344 /close')).toEqual({ do: 'close', to: '344' });
  });
  it('names a thread again from its latest prompts when /title has no text', () => {
    expect(parseLine('/title')).toEqual({ do: 'retitle', to: null });
    expect(parseLine('@news /title News feed')).toMatchObject({ do: 'title', text: 'News feed' });
  });
  it('pins a thread, at a place when one is given, and lets it go', () => {
    expect(parseLine('/pin')).toEqual({ do: 'pin', to: null, at: null });
    expect(parseLine('@news /pin 2')).toEqual({ do: 'pin', to: 'news', at: 2 });
    expect(parseLine('/pin first')).toMatchObject({ do: 'error' });
    expect(parseLine('/unpin')).toEqual({ do: 'unpin', to: null });
  });
  it('says what a thread is for', () => {
    expect(parseLine('/purpose research')).toEqual({ do: 'purpose', text: 'research', to: null });
    expect(parseLine('@news /purpose none')).toEqual({ do: 'purpose', text: 'none', to: 'news' });
    expect(parseLine('/purpose')).toMatchObject({ do: 'error' });
  });

  it('interrupts with words to start on, or alone', () => {
    expect(parseLine('/interrupt stop, use the other API')).toEqual({
      do: 'interrupt',
      to: null,
      text: 'stop, use the other API',
    });
    expect(parseLine('@191 /interrupt')).toEqual({ do: 'interrupt', to: '191', text: null });
  });

  it('stops, on the command or on a line that only says stop', () => {
    expect(parseLine('/stop')).toEqual({ do: 'stop', to: null });
    expect(parseLine('stop, i need to edit that prompt')).toEqual({ do: 'stop', to: null });
    expect(parseLine('Stop!')).toEqual({ do: 'stop', to: null });
    expect(parseLine('wait')).toEqual({ do: 'stop', to: null });
    expect(parseLine('hold on - wrong repo')).toEqual({ do: 'stop', to: null });
    expect(parseLine('@233 stop')).toEqual({ do: 'stop', to: '233' });
    // An instruction that begins with the word is a prompt for the session.
    expect(parseLine('stop using redux')).toMatchObject({ do: 'prompt' });
    expect(parseLine('waiting lists need paging')).toMatchObject({ do: 'prompt' });
  });

  it('clears and deletes', () => {
    expect(parseLine('/clear')).toEqual({ do: 'clear', to: null });
    expect(parseLine('/delete')).toEqual({ do: 'delete', to: null, sure: false });
    expect(parseLine('@233 /delete yes')).toEqual({ do: 'delete', to: '233', sure: true });
  });
});
