import { execFile } from 'node:child_process';
import { sep } from 'node:path';
import { promisify } from 'node:util';

// The processes a worker started, found so that stopping the worker stops
// them too. Seen 2026-12-29: a worker was stopped and a shell loop it had put
// in the background went on writing files under the worker that replaced it.
//
// Two ways a process is known to be a worker's:
// - it is under the worker's own process in the process tree (a shell the
//   worker is still running, and whatever that shell started);
// - it has been left with no parent (the shell that started it has exited),
//   has no terminal, was started after the thread's first worker was, and its
//   working folder is inside the thread's folder, which Mycroft made and only
//   workers work in.
// Nothing else is ever touched: not this server, not anything above it, not a
// process with a terminal (the operator's own shell, opened in the folder to
// look), not anything whose command has changed since it was listed.
//
// Observed, not documented (Claude Code 2.1.332, macOS, 2026-12-29): a shell a
// session runs is a child of the session's process in a process group of its
// own, and a loop left behind by `&` is handed to process 1 when that shell
// exits. The environment of such a shell cannot be read from outside
// (/bin/zsh and /bin/sleep are protected binaries), so the session id it
// carries is no use for finding it.

const run = promisify(execFile);

export interface Proc {
  pid: number;
  ppid: number;
  pgid: number;
  /** Its terminal as ps names it; `??` when it has none. */
  tty: string;
  startedAt: Date | null;
  command: string;
}

/** The lines of `ps -o pid=,ppid=,pgid=,tty=,lstart=,command=`, read. Lines that do not fit are left out. */
export function parsePs(out: string): Proc[] {
  const procs: Proc[] = [];
  for (const line of out.split('\n')) {
    // lstart is five words: Tue Dec 29 14:10:01 2026 (ps is run in the C
    // locale; one that puts the day first reads the same way).
    const hit =
      /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\S+\s+[\d:]+\s+\d{4})\s+(.*)$/.exec(line);
    if (!hit) continue;
    const started = new Date(hit[5] ?? '');
    procs.push({
      pid: Number(hit[1]),
      ppid: Number(hit[2]),
      pgid: Number(hit[3]),
      tty: hit[4] ?? '??',
      startedAt: Number.isNaN(started.getTime()) ? null : started,
      command: hit[6] ?? '',
    });
  }
  return procs;
}

/** Every process under `root` in the tree, nearest first; never `root` itself. */
export function descendantsOf(procs: readonly Proc[], root: number): Proc[] {
  const out: Proc[] = [];
  const seen = new Set([root]);
  for (let from = [root]; from.length > 0; ) {
    const next = procs.filter((p) => from.includes(p.ppid) && !seen.has(p.pid));
    for (const p of next) seen.add(p.pid);
    out.push(...next);
    from = next.map((p) => p.pid);
  }
  return out;
}

/** `pid` and everything above it in the tree. */
export function ancestorsOf(procs: readonly Proc[], pid: number): Set<number> {
  const up = new Set<number>([pid]);
  for (let at = procs.find((p) => p.pid === pid); at && !up.has(at.ppid); ) {
    up.add(at.ppid);
    at = procs.find((p) => p.pid === at?.ppid);
  }
  return up;
}

const inside = (folder: string, path: string) => path === folder || path.startsWith(folder + sep);

/**
 * Processes left with no parent that are a thread's workers' leavings: no
 * terminal, started at or after `since`, working folder inside `folder`.
 * `cwds` gives the working folder of each process that has one known.
 */
export function leftBehind(
  procs: readonly Proc[],
  cwds: ReadonlyMap<number, string>,
  folder: string,
  since: Date,
): Proc[] {
  return procs.filter((p) => {
    const cwd = cwds.get(p.pid);
    return (
      p.ppid === 1 &&
      p.tty === '??' &&
      p.startedAt !== null &&
      // ps gives the start to the second.
      p.startedAt.getTime() >= since.getTime() - 1000 &&
      cwd !== undefined &&
      inside(folder, cwd)
    );
  });
}

/**
 * Which of the processes picked out earlier may be ended now: still there
 * with the same command (a number can be given to another process), and
 * never process 0 or 1, this process, or anything above it.
 */
export function safeToEnd(picked: readonly Proc[], now: readonly Proc[], self: number): Proc[] {
  const mine = ancestorsOf(now, self);
  const out = new Map<number, Proc>();
  for (const p of picked) {
    const still = now.find((n) => n.pid === p.pid);
    if (!still || still.command !== p.command) continue;
    if (p.pid <= 1 || mine.has(p.pid)) continue;
    out.set(p.pid, still);
  }
  return [...out.values()];
}

/** This user's processes; empty when the listing fails. */
export async function listProcs(): Promise<Proc[]> {
  try {
    const { stdout } = await run(
      'ps',
      ['-x', '-ww', '-o', 'pid=,ppid=,pgid=,tty=,lstart=,command='],
      { maxBuffer: 32 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } },
    );
    return parsePs(stdout);
  } catch {
    return [];
  }
}

/** The working folder of each of these processes, where it can be read. */
export async function cwdsOf(pids: readonly number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (pids.length === 0) return out;
  let text = '';
  try {
    text = (await run('lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', pids.join(',')])).stdout;
  } catch (error) {
    // lsof exits 1 when one of the processes has gone, with the rest listed.
    text = (error as { stdout?: string }).stdout ?? '';
  }
  let pid: number | null = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1));
    else if (line.startsWith('n') && pid !== null) out.set(pid, line.slice(1));
  }
  return out;
}

// PLACEHOLDER, not measured: how long a process told to end is given before
// it is killed outright. Replace it from how long real leavings (a dev
// server, a watcher) take to shut down cleanly.
const END_GRACE_MS = 2000;

/**
 * End these processes: asked to end, then killed if still there after a
 * moment. Each is checked again against a fresh listing first (safeToEnd).
 * Returns the ones that were ended.
 */
export async function endProcs(picked: readonly Proc[]): Promise<Proc[]> {
  if (picked.length === 0) return [];
  const doomed = safeToEnd(picked, await listProcs(), process.pid);
  for (const p of doomed)
    try {
      process.kill(p.pid, 'SIGTERM');
    } catch {
      // Already gone.
    }
  if (doomed.length === 0) return [];
  await new Promise((r) => setTimeout(r, END_GRACE_MS));
  for (const p of safeToEnd(doomed, await listProcs(), process.pid))
    try {
      process.kill(p.pid, 'SIGKILL');
    } catch {
      // Gone in the meantime.
    }
  return doomed;
}

/** The orphans a thread's workers left in its folder since `since`, with whatever each started. */
export async function leavingsIn(folder: string, since: Date): Promise<Proc[]> {
  const procs = await listProcs();
  const orphans = procs.filter((p) => p.ppid === 1 && p.tty === '??');
  const left = leftBehind(procs, await cwdsOf(orphans.map((p) => p.pid)), folder, since);
  return [...left, ...left.flatMap((p) => descendantsOf(procs, p.pid))];
}
