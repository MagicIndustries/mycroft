import { describe, expect, it } from 'vitest';
import { availableFromMeminfo, availableFromVmStat, loadPercent } from './load.js';

// As printed by vm_stat on ursa, 2026-12-20.
const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                  4396380.
Pages active:                                1471400.
Pages inactive:                              1162583.
Pages speculative:                            307281.
Pages throttled:                                   0.
Pages wired down:                             502109.
Pages purgeable:                               69828.
"Translation faults":                   326085174449.
`;

describe('loadPercent', () => {
  it('is the load average against the cores', () => {
    expect(loadPercent(4, 16)).toBe(25);
    expect(loadPercent(20, 16)).toBe(125);
  });
  it('is 0 when the cores are not known', () => {
    expect(loadPercent(3, 0)).toBe(0);
  });
});

describe('availableFromVmStat', () => {
  it('adds what the system gives up when asked to what is free', () => {
    // (4396380 + 1162583 + 307281 + 69828) pages of 16384 bytes.
    expect(availableFromVmStat(VM_STAT)).toBe(92751);
  });
  it('is null for output it does not know', () => {
    expect(availableFromVmStat('nothing')).toBeNull();
  });
});

describe('availableFromMeminfo', () => {
  it('reads the figure Linux gives', () => {
    expect(availableFromMeminfo('MemTotal: 16000000 kB\nMemAvailable:    8388608 kB\n')).toBe(8192);
    expect(availableFromMeminfo('MemTotal: 16000000 kB\n')).toBeNull();
  });
});
