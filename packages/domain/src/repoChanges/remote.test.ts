import { describe, expect, it } from 'vitest';
import { changesSince, parseLsRemote, refsOf } from './remote.js';

const text = [
  'ref: refs/heads/main\tHEAD',
  'aaa111\tHEAD',
  'bbb222\trefs/tags/v1.0.0',
  'ccc333\trefs/tags/v1.1.0',
  'ddd444\trefs/tags/v1.1.0^{}',
  '',
].join('\n');

describe('parseLsRemote', () => {
  it('reads the default branch, its commit, and each tag’s commit', () => {
    const state = parseLsRemote(text);
    expect(state.head).toEqual({ branch: 'main', sha: 'aaa111' });
    expect(state.tags.get('v1.0.0')).toBe('bbb222');
    expect(state.tags.get('v1.1.0')).toBe('ddd444');
  });
  it('has no head when the remote does not name one', () => {
    expect(parseLsRemote('bbb222\trefs/tags/v1').head).toBeNull();
  });
});

describe('changesSince', () => {
  const now = parseLsRemote(text);
  it('reports nothing the first time a repo is seen', () => {
    expect(changesSince(new Map(), now)).toEqual([]);
  });
  it('reports nothing when nothing moved', () => {
    expect(changesSince(refsOf(now), now)).toEqual([]);
  });
  it('reports a moved branch with where it was, and a new tag', () => {
    const seen = new Map([
      ['branch:main', '000aaa'],
      ['tag:v1.0.0', 'bbb222'],
    ]);
    expect(changesSince(seen, now)).toEqual([
      { kind: 'commits', ref: 'main', sha: 'aaa111', from: '000aaa' },
      { kind: 'tag', ref: 'v1.1.0', sha: 'ddd444', from: null },
    ]);
  });
  it('does not report a tag that was moved, only new ones', () => {
    const seen = new Map([
      ['branch:main', 'aaa111'],
      ['tag:v1.0.0', 'zzz999'],
      ['tag:v1.1.0', 'ddd444'],
    ]);
    expect(changesSince(seen, now)).toEqual([]);
  });
});
