import { describe, expect, it } from 'vitest';
import { followReplacement } from './followReplacement.js';

const rows: { id: number; state: string }[] = [
  { id: 1, state: 'ended' },
  { id: 2, state: 'ended' },
  { id: 3, state: 'idle' },
  { id: 4, state: 'ended' },
];
const by: Record<number, number> = { 1: 2, 2: 3 };
const replacedBy = async (id: number) => rows.find((r) => r.id === by[id]);

describe('followReplacement', () => {
  it('returns a live session as it is', async () => {
    expect((await followReplacement({ id: 3, state: 'idle' }, replacedBy))?.id).toBe(3);
  });
  it('walks an ended session forward to the live one that replaced it', async () => {
    expect((await followReplacement({ id: 1, state: 'ended' }, replacedBy))?.id).toBe(3);
  });
  it('gives nothing for an ended session nobody replaced', async () => {
    expect(await followReplacement({ id: 4, state: 'ended' }, replacedBy)).toBeUndefined();
  });
  it('stops on a loop', async () => {
    const loop = async (id: number) => ({ id: id === 1 ? 2 : 1, state: 'ended' });
    expect(await followReplacement({ id: 1, state: 'ended' }, loop, 5)).toBeUndefined();
  });
});
