import { describe, expect, it } from 'vitest';
import { messageKey, saysReady } from './readyWords.js';

describe('saysReady', () => {
  it('reads a session saying its branch is ready to merge', () => {
    expect(
      saysReady(
        'Ready to merge: repo mycroft, branch mycroft/t12-fix, commit abc1234. I am not allowed to merge or push.',
      ),
    ).toBe(true);
    expect(saysReady('The work is done and committed on the branch.')).toBe(true);
    expect(saysReady("I've finished. Everything is committed.")).toBe(true);
    expect(saysReady('ready for review')).toBe(true);
  });

  it('does not take a question, a condition or "not yet" for finished', () => {
    expect(saysReady('Is the branch ready to merge?')).toBe(false);
    expect(saysReady('It is not ready to merge yet: two tests fail.')).toBe(false);
    expect(saysReady('It will be ready to merge once the migration lands.')).toBe(false);
    expect(saysReady('Almost done; the work is committed but lint fails.')).toBe(false);
    expect(saysReady('I am blocked: the work is done but I cannot reach the registry.')).toBe(
      false,
    );
  });

  it('does not take other news for finished', () => {
    expect(saysReady('Starting on the parser now.')).toBe(false);
    expect(saysReady('I found a second bug in the importer.')).toBe(false);
  });
});

describe('messageKey', () => {
  it('is the same for the same words, whatever the spacing and case', () => {
    expect(messageKey('Ready to merge:\n  branch X')).toBe(messageKey('ready to merge: branch x '));
    expect(messageKey('ready to merge')).not.toBe(messageKey('ready for review'));
  });
});
