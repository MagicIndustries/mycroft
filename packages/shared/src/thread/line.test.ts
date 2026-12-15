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
    expect(parseLine('/title')).toMatchObject({ do: 'error' });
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
  });
});
