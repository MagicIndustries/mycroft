import { describe, expect, it } from 'vitest';
import {
  allFiles,
  conflictLine,
  ending,
  readFiles,
  unruled,
  wakesForConflict,
  WOKE_FOR,
} from './conflicts.js';

describe('how a conflict that git no longer reports has ended', () => {
  const none = { landed: false, closed: false, merged: false };
  it('was resolved when one side took the other in', () => {
    expect(ending({ ...none, merged: true }).state).toBe('resolved');
  });
  it('was resolved when the branch landed, whatever else is true', () => {
    expect(ending({ ...none, landed: true, closed: true }).state).toBe('resolved');
  });
  it('has only gone away when nothing was merged', () => {
    expect(ending(none).state).toBe('gone');
    expect(ending(none).note).toContain('withdrawn');
  });
  it('has gone away when its thread was closed', () => {
    expect(ending({ ...none, closed: true })).toEqual({
      state: 'gone',
      note: 'The thread was closed with the conflict open.',
    });
  });
});

describe('whether a session chose a loser by itself', () => {
  it('did not when both sides were kept', () => {
    expect(unruled('both', null)).toBe(false);
  });
  it('did when a side was dropped and nobody had ruled', () => {
    expect(unruled('ours', null)).toBe(true);
    expect(unruled('mixed', null)).toBe(true);
  });
  it('did not when Mycroft or the operator ruled', () => {
    expect(unruled('theirs', 'mycroft')).toBe(false);
    expect(unruled('ours', 'operator')).toBe(false);
  });
  it('is not known before a resolution is reported', () => {
    expect(unruled(null, null)).toBe(false);
  });
});

describe('the files of a conflict', () => {
  it('keeps every file it was ever seen in', () => {
    expect(allFiles(['a.ts', 'b.ts'], ['b.ts', 'c.ts'])).toEqual(['a.ts', 'b.ts', 'c.ts']);
  });
  it('reads them one to a line', () => {
    expect(readFiles('a.ts\n\n b.ts \n')).toEqual(['a.ts', 'b.ts']);
    expect(readFiles(null)).toEqual([]);
  });
});

describe('a conflict in a line', () => {
  it('names the default branch', () => {
    expect(
      conflictLine({ id: 3, repo: 'core', against: 'main', other: 'main', files: ['a.ts'] }),
    ).toBe('conflict #3 in core with main: a.ts');
  });
  it('names the other thread', () => {
    expect(
      conflictLine({
        id: 4,
        repo: 'core',
        against: 'thread',
        other: 'Room settings',
        files: ['a.ts', 'b.ts'],
      }),
    ).toBe('conflict #4 in core with the thread "Room settings": a.ts, b.ts');
  });
});

describe('waking a session for a conflict with the default branch', () => {
  const open = { core: false, closed: false, note: null, pullRequest: true };
  it('wakes when the work has a pull request that is open and not merged', () => {
    expect(wakesForConflict(open)).toBe(true);
    expect(wakesForConflict({ ...open, note: 'Follows the landing of "Room settings".' })).toBe(
      true,
    );
  });
  it('wakes once for each conflict', () => {
    expect(wakesForConflict({ ...open, note: `${WOKE_FOR} its session was woken for it.` })).toBe(
      false,
    );
  });
  it('leaves the news for the next turn when no pull request is open', () => {
    expect(wakesForConflict({ ...open, pullRequest: false })).toBe(false);
  });
  it("never wakes for a closed thread, or one Mycroft's core speaks for", () => {
    expect(wakesForConflict({ ...open, closed: true })).toBe(false);
    expect(wakesForConflict({ ...open, core: true })).toBe(false);
  });
});
