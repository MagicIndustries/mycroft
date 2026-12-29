import { describe, expect, it } from 'vitest';
import {
  clashText,
  hasLanded,
  newClashes,
  parseMergeTree,
  readClashes,
  workedOnSinceLanding,
} from './landing.js';

const facts = { base: 'a', head: 'b', ahead: 1, behind: 1, mergedTree: 't2', mainTree: 't1' };

describe('hasLanded', () => {
  it('is false for a branch nothing was committed to', () => {
    expect(hasLanded({ ...facts, head: 'a', ahead: 0 })).toBe(false);
  });
  it('is true when every commit is on the default branch', () => {
    expect(hasLanded({ ...facts, ahead: 0 })).toBe(true);
  });
  it('is true when merging it would change nothing (a squash)', () => {
    expect(hasLanded({ ...facts, mergedTree: 't1' })).toBe(true);
  });
  it('is false for a branch that took the default branch in and kept nothing of its own', () => {
    expect(hasLanded({ ...facts, ahead: 2, behind: 0, mergedTree: 't1' })).toBe(false);
  });
  it('is false while its work is not there', () => {
    expect(hasLanded(facts)).toBe(false);
    expect(hasLanded({ ...facts, mergedTree: null, mainTree: null })).toBe(false);
  });
});

describe('parseMergeTree', () => {
  const tree = 'a'.repeat(40);
  it('reads a clean merge', () => {
    expect(parseMergeTree(`${tree}\n`)).toEqual({ tree, files: [] });
  });
  it('reads the files in conflict, once each', () => {
    expect(parseMergeTree(`${tree}\nsrc/a.ts\nsrc/b.ts\nsrc/a.ts\n\nnoise\n`)).toEqual({
      tree,
      files: ['src/a.ts', 'src/b.ts'],
    });
  });
  it('has no tree when git said something else', () => {
    expect(parseMergeTree('fatal: nope').tree).toBeNull();
  });
});

describe('clashes', () => {
  it('round-trips', () => {
    const text = clashText(
      new Map([
        [7, ['b.ts', 'a.ts']],
        [3, ['c.ts']],
        [9, []],
      ]),
    );
    expect(text).toBe('3:c.ts\n7:a.ts,b.ts');
    expect(readClashes(text)).toEqual(
      new Map([
        [3, ['c.ts']],
        [7, ['a.ts', 'b.ts']],
      ]),
    );
    expect(clashText(new Map())).toBeNull();
    expect(readClashes(null).size).toBe(0);
  });
  it('finds only what is new', () => {
    const before = readClashes('3:c.ts');
    expect(newClashes(before, readClashes('3:c.ts'))).toEqual(new Map());
    expect(newClashes(before, readClashes('3:c.ts,d.ts\n7:a.ts'))).toEqual(
      new Map([
        [3, ['d.ts']],
        [7, ['a.ts']],
      ]),
    );
  });
});

describe('workedOnSinceLanding', () => {
  const since = { landedHead: 'a', head: 'b', newCommits: 3, changedFiles: 2 };
  it('is true when the branch has commits and changes made since it landed', () => {
    expect(workedOnSinceLanding(since)).toBe(true);
  });
  it('is false while the branch is where it was when it landed', () => {
    expect(workedOnSinceLanding({ ...since, head: 'a' })).toBe(false);
  });
  it('is false when the branch moved but holds no new commits', () => {
    expect(workedOnSinceLanding({ ...since, newCommits: 0 })).toBe(false);
  });
  it('is false when it only took the default branch in', () => {
    expect(workedOnSinceLanding({ ...since, changedFiles: 0 })).toBe(false);
  });
});
