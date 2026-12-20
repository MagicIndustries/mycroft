import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { arch, cpus, hostname, loadavg, platform, totalmem } from 'node:os';
import { promisify } from 'node:util';
import {
  availableFromMeminfo,
  availableFromVmStat,
  loadPercent,
  type LoadReading,
} from './load.js';
import { type LimitRecommendation, type NodeUse, recommendNodeLimits } from './recommend.js';

// Reading the machine this process runs on, and assessing it. Nothing here
// touches the database or a model: it is the same code whether the server
// calls it or the assessment is run by hand on a machine being made a node
// (scripts/assess-node.ts).

const run = promisify(execFile);
const MB = 1024 * 1024;

async function memoryAvailableMb(): Promise<number | null> {
  try {
    if (platform() === 'darwin')
      return availableFromVmStat((await run('vm_stat', [], { timeout: 5_000 })).stdout);
    if (platform() === 'linux')
      return availableFromMeminfo(await readFile('/proc/meminfo', 'utf8'));
  } catch {
    // Said as "not known"; a reading without it is still a reading.
  }
  return null;
}

/** How busy this machine is right now. */
export async function readMachine(): Promise<LoadReading> {
  const cores = cpus().length;
  return {
    cores,
    loadPercent: loadPercent(loadavg()[0] ?? 0, cores),
    memoryTotalMb: Math.round(totalmem() / MB),
    memoryAvailableMb: await memoryAvailableMb(),
  };
}

/** The tool that keeps a machine of this kind awake, and how it is got; null when Mycroft knows of none. */
export function keepAwakeTool(os: string): { tool: string; comes: string } | null {
  if (os === 'darwin') return { tool: 'caffeinate', comes: 'part of macOS' };
  if (os === 'linux') return { tool: 'systemd-inhibit', comes: 'part of systemd' };
  return null;
}

async function has(tool: string): Promise<boolean> {
  try {
    await run('which', [tool], { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}

export interface NodeAssessment {
  name: string;
  /** Whether a person also works on it; it changes what is recommended. */
  use: NodeUse;
  platform: string;
  reading: LoadReading;
  /** What keeps it awake while work runs, and whether it is there; null when no tool is known for this kind of machine. */
  keepAwake: { tool: string; comes: string; present: boolean } | null;
  recommendations: LimitRecommendation[];
  /** Things to put right before the machine is used as a node. */
  toDo: string[];
}

/** Assess this machine as a node: what it is, how busy, what limits it should start with, and what is missing. */
export async function assessMachine(use: NodeUse = 'shared'): Promise<NodeAssessment> {
  const name = hostname().replace(/\.local$/, '');
  const reading = await readMachine();
  const known = keepAwakeTool(platform());
  const keepAwake = known ? { ...known, present: await has(known.tool) } : null;
  const toDo: string[] = [];
  if (keepAwake === null)
    toDo.push(
      `Mycroft knows no keep-awake tool for ${platform()}: work will stop whenever this machine sleeps.`,
    );
  else if (!keepAwake.present)
    toDo.push(
      `Install ${keepAwake.tool} (${keepAwake.comes}): without it Mycroft cannot hold this machine awake while sessions work.`,
    );
  if (reading.memoryAvailableMb === null)
    toDo.push(
      'Free memory could not be read on this machine, so a limit on it cannot be checked here.',
    );
  return {
    name,
    use,
    platform: `${platform()}-${arch()}`,
    reading,
    keepAwake,
    recommendations: recommendNodeLimits({
      name,
      cores: reading.cores,
      memoryTotalMb: reading.memoryTotalMb,
      use,
    }),
    toDo,
  };
}

/** The assessment as lines a person reads. */
export function assessmentLines(a: NodeAssessment): string[] {
  const gb = (mb: number) => Math.round(mb / 1024);
  return [
    `${a.name} (${a.platform}), ${a.use === 'dedicated' ? 'a dedicated node: nobody works on it' : "shared with a person's own work"}`,
    `  ${a.reading.cores} cores, at ${a.reading.loadPercent}% load now`,
    `  ${gb(a.reading.memoryTotalMb)} GB memory${a.reading.memoryAvailableMb === null ? ', free not known' : `, ${gb(a.reading.memoryAvailableMb)} GB free now`}`,
    `  keep awake: ${a.keepAwake === null ? 'no tool known for this kind of machine' : `${a.keepAwake.tool} (${a.keepAwake.comes}), ${a.keepAwake.present ? 'present' : 'MISSING'}`}`,
    '',
    'Recommended starting limits:',
    ...a.recommendations.flatMap((r) => [
      `  ${r.kind} = ${r.amount}   (${r.name})`,
      `    ${r.reason}`,
    ]),
    ...(a.toDo.length > 0
      ? ['', 'To put right first:', ...a.toDo.map((line) => `  - ${line}`)]
      : []),
  ];
}
