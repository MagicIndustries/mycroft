import { describe, expect, it } from 'vitest';
import { type Sequenced, sharedRepos, waitsFor, waitText } from './sequence.js';

const piece = (id: number, state: string, more: Partial<Sequenced> = {}): Sequenced => ({
  id,
  title: `piece ${id}`,
  state,
  repos: ['hub'],
  starting: false,
  ...more,
});

describe('waitsFor', () => {
  it('lets everything run together in a thread with no repo', () => {
    const all = [piece(1, 'working', { repos: [] }), piece(2, 'waiting', { repos: [] })];
    expect(waitsFor(all[1] as Sequenced, all)).toBeNull();
  });

  it('lets pieces on different repos run together, and holds one that shares a repo', () => {
    const all = [
      piece(1, 'working', { repos: ['hub'] }),
      piece(2, 'waiting', { repos: ['app'] }),
      piece(3, 'waiting', { repos: ['app', 'hub'] }),
      piece(4, 'waiting', { repos: ['app'] }),
    ];
    expect(waitsFor(all[1] as Sequenced, all)).toBeNull();
    expect(waitsFor(all[2] as Sequenced, all)?.id).toBe(1);
    // The fourth waits for the second, which is in its repo and was added first.
    expect(waitsFor(all[3] as Sequenced, all)?.id).toBe(2);
    expect(sharedRepos(all[2] as Sequenced, all[0] as Sequenced)).toEqual(['hub']);
  });

  it('holds a repo piece while another repo piece is under way', () => {
    const all = [piece(1, 'working'), piece(2, 'waiting')];
    expect(waitsFor(all[1] as Sequenced, all)?.id).toBe(1);
  });

  it('lets a scratch piece run beside a repo piece, and a repo piece beside a scratch one', () => {
    const all = [piece(1, 'working'), piece(2, 'waiting', { repos: [] })];
    expect(waitsFor(all[1] as Sequenced, all)).toBeNull();
    const other = [piece(1, 'working', { repos: [] }), piece(2, 'waiting')];
    expect(waitsFor(other[1] as Sequenced, other)).toBeNull();
  });

  it('starts repo pieces added together in the order they were added', () => {
    const all = [piece(1, 'waiting', { starting: true }), piece(2, 'waiting', { starting: true })];
    expect(waitsFor(all[0] as Sequenced, all)).toBeNull();
    expect(waitsFor(all[1] as Sequenced, all)?.id).toBe(1);
  });

  it('does not wait on a piece that is finished, held, or stopped on a question', () => {
    for (const state of ['done', 'held', 'needs_operator', 'problem', 'set_aside']) {
      const all = [piece(1, state), piece(2, 'waiting')];
      expect(waitsFor(all[1] as Sequenced, all)).toBeNull();
    }
  });
});

describe('waitText', () => {
  it('names the piece waited for and the repo', () => {
    expect(waitText({ title: 'Add the header' }, ['hub'])).toBe(
      'It waits for "Add the header" to finish first: both work in the repo hub, so they go one after the other.',
    );
  });
});
