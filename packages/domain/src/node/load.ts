// How busy a machine is, worked out from what its operating system reports.
// Pure: the command output and the numbers are read elsewhere and handed in.

const MB = 1024 * 1024;

/**
 * The one-minute load average as a percent of the machine's cores: 100 means
 * as many things wanted a core as there are cores.
 */
export function loadPercent(load1: number, cores: number): number {
  if (cores <= 0 || !Number.isFinite(load1)) return 0;
  return Math.round((load1 / cores) * 100);
}

/**
 * Memory a new process could have, in MB, from macOS's `vm_stat`: pages that
 * are free, plus those the system gives up when asked (inactive, speculative
 * and purgeable). The "free" figure alone reads as nearly nothing on a Mac
 * that is doing fine. Null when the output is not what is expected.
 */
export function availableFromVmStat(out: string): number | null {
  const size = Number(/page size of (\d+) bytes/.exec(out)?.[1]);
  if (!Number.isFinite(size) || size <= 0) return null;
  const pages = (name: string) => {
    const found = new RegExp(`^Pages ${name}:\\s+(\\d+)\\.`, 'm').exec(out)?.[1];
    return found === undefined ? null : Number(found);
  };
  const free = pages('free');
  if (free === null) return null;
  const given = ['inactive', 'speculative', 'purgeable']
    .map((name) => pages(name) ?? 0)
    .reduce((sum, n) => sum + n, 0);
  return Math.round(((free + given) * size) / MB);
}

/** The same from Linux's /proc/meminfo, which gives the figure itself (in kB). */
export function availableFromMeminfo(text: string): number | null {
  const kb = /^MemAvailable:\s+(\d+) kB/m.exec(text)?.[1];
  return kb === undefined ? null : Math.round(Number(kb) / 1024);
}

export interface LoadReading {
  cores: number;
  loadPercent: number;
  memoryTotalMb: number;
  /** Null when the machine's own figure could not be read. */
  memoryAvailableMb: number | null;
}
