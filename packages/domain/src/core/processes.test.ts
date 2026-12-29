import { describe, expect, it } from 'vitest';
import { ancestorsOf, descendantsOf, leftBehind, parsePs, safeToEnd } from './processes.js';

const PS = `
    1     0     1 ??       Mon Dec 28 09:00:00 2026 /sbin/launchd
  100     1   100 ??       Tue Dec 29 10:00:00 2026 node server main.ts
  200   100   200 ??       Tue Dec 29 14:00:00 2026 claude bg --name t30-piece
  210   200   210 ??       Tue Dec 29 14:01:00 2026 /bin/zsh -c while true; do date >> ticks.txt; sleep 1; done
  211   210   210 ??       Tue Dec 29 14:01:05 2026 sleep 1
  300     1   290 ??       Tue Dec 29 14:02:00 2026 /bin/zsh -c while true; do echo x; sleep 2; done
  301   300   290 ??       Tue Dec 29 14:02:03 2026 sleep 2
  400     1   400 ttys003  Tue Dec 29 14:03:00 2026 -zsh
  500     1   500 ??       Tue Dec 29 08:00:00 2026 /bin/zsh old-loop.sh
garbage line
`;

const procs = parsePs(PS);
const pids = (list: { pid: number }[]) => list.map((p) => p.pid);

describe('parsePs', () => {
  it('reads each process with its start and whole command', () => {
    expect(procs).toHaveLength(9);
    const loop = procs.find((p) => p.pid === 210);
    expect(loop).toMatchObject({ ppid: 200, pgid: 210, tty: '??' });
    expect(loop?.command).toBe('/bin/zsh -c while true; do date >> ticks.txt; sleep 1; done');
    expect(loop?.startedAt?.getHours()).toBe(14);
  });
});

describe('parsePs in a locale that puts the day first', () => {
  it('reads the same', () => {
    const [p] = parsePs(
      '58222     1 58220 ??       Tue 29 Dec 14:23:40 2026     sh -c while true; do date; done',
    );
    expect(p).toMatchObject({ pid: 58222, ppid: 1, pgid: 58220, tty: '??' });
    expect(p?.command).toBe('sh -c while true; do date; done');
    expect(p?.startedAt?.getDate()).toBe(29);
  });
});

describe('descendantsOf', () => {
  it('is everything under the process, never the process itself', () => {
    expect(pids(descendantsOf(procs, 200))).toEqual([210, 211]);
    expect(pids(descendantsOf(procs, 211))).toEqual([]);
  });
});

describe('leftBehind', () => {
  const folder = '/w/_test/t30';
  const cwds = new Map([
    [100, '/repo'],
    [300, '/w/_test/t30'],
    [400, '/w/_test/t30'],
    [500, '/w/_test/t30/sub'],
    [1, '/'],
  ]);
  const since = new Date('Tue Dec 29 14:00:00 2026');

  it('is a parentless process with no terminal, in the folder, started since', () => {
    expect(pids(leftBehind(procs, cwds, folder, since))).toEqual([300]);
  });

  it('leaves a shell with a terminal alone, and anything started before', () => {
    const found = pids(leftBehind(procs, cwds, folder, since));
    expect(found).not.toContain(400);
    expect(found).not.toContain(500);
  });

  it('does not take a folder whose name only starts the same', () => {
    expect(pids(leftBehind(procs, new Map([[300, '/w/_test/t301']]), folder, since))).toEqual([]);
  });
});

describe('safeToEnd', () => {
  it('keeps what is still there with the same command', () => {
    const picked = procs.filter((p) => [210, 211, 300].includes(p.pid));
    expect(pids(safeToEnd(picked, procs, 100))).toEqual([210, 211, 300]);
  });

  it('drops a process that has gone or whose number went to another', () => {
    const picked = procs.filter((p) => [210, 300].includes(p.pid));
    const now = procs
      .filter((p) => p.pid !== 210)
      .map((p) => (p.pid === 300 ? { ...p, command: 'vim notes.txt' } : p));
    expect(safeToEnd(picked, now, 100)).toEqual([]);
  });

  it('never ends this process, anything above it, or process 1', () => {
    const picked = procs.filter((p) => [1, 100, 200, 210].includes(p.pid));
    // Asked from 210: itself, 200, 100 and 1 are above or at it.
    expect(safeToEnd(picked, procs, 210)).toEqual([]);
    expect([...ancestorsOf(procs, 211)].sort((a, b) => a - b)).toEqual([0, 1, 100, 200, 210, 211]);
  });
});
