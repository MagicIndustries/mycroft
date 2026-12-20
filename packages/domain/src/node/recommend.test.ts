import { describe, expect, it } from 'vitest';
import { recommendNodeLimits } from './recommend.js';

describe('recommendNodeLimits', () => {
  it('recommends a load ceiling and a tenth of the memory kept free', () => {
    const [load, memory] = recommendNodeLimits({ name: 'ursa', cores: 18, memoryTotalMb: 131072 });
    expect(load).toMatchObject({ kind: 'node_load_percent', amount: 85 });
    expect(memory).toMatchObject({ kind: 'node_memory_free_gb', amount: 13 });
    expect(load?.reason).toContain('18 cores');
    expect(memory?.reason).toContain('128 GB');
  });
  it('never asks a small machine to keep less than 4 GB free', () => {
    const [, memory] = recommendNodeLimits({ name: 'pi', cores: 4, memoryTotalMb: 8192 });
    expect(memory?.amount).toBe(4);
  });
  it('says each figure is a starting one', () => {
    for (const rec of recommendNodeLimits({ name: 'n', cores: 8, memoryTotalMb: 32768 }))
      expect(rec.reason).toContain('A starting figure');
  });
  it('holds a dedicated machine back only by the memory that keeps it from swapping', () => {
    const recs = recommendNodeLimits({
      name: 'styx',
      cores: 16,
      memoryTotalMb: 65536,
      use: 'dedicated',
    });
    expect(recs.map((r) => r.kind)).toEqual(['node_memory_free_gb']);
    expect(recs[0]?.amount).toBe(4);
    expect(recs[0]?.reason).toContain('dedicated node');
  });
});
