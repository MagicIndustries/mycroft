import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { cpus, loadavg, platform, totalmem } from 'node:os';
import { promisify } from 'node:util';
import type { Actor } from '@hodor/core';
import type { NodeLoadView } from '@app/shared/nodeLoad/nodeLoadView.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { nodeLoadService } from '../nodeLoad/nodeLoad.service.js';
import {
  availableFromMeminfo,
  availableFromVmStat,
  loadPercent,
  type LoadReading,
} from './load.js';
import { nodeService } from './node.service.js';

// How busy each node is, kept as readings so that there is a record to choose
// a node from and to see patterns in. This reads the machine the server runs
// on; a remote node will take its own reading and report it, and the record
// is already keyed by machine.

const run = promisify(execFile);
const MB = 1024 * 1024;

async function memoryAvailableMb(): Promise<number | null> {
  try {
    if (platform() === 'darwin')
      return availableFromVmStat((await run('vm_stat', [], { timeout: 5_000 })).stdout);
    if (platform() === 'linux')
      return availableFromMeminfo(await readFile('/proc/meminfo', 'utf8'));
  } catch {
    // Said as "not known" below; a reading without it is still a reading.
  }
  return null;
}

async function readHere(): Promise<LoadReading> {
  const cores = cpus().length;
  return {
    cores,
    loadPercent: loadPercent(loadavg()[0] ?? 0, cores),
    memoryTotalMb: Math.round(totalmem() / MB),
    memoryAvailableMb: await memoryAvailableMb(),
  };
}

// Told each time a reading is kept: work that waited for the node to quieten
// is looked at again.
const readHandlers: (() => void)[] = [];

export const loadService = {
  onRead(told: () => void): void {
    readHandlers.push(told);
  },

  /** Read this machine's load now and keep it. */
  async read(actor: Actor) {
    const machine = await nodeService.here(actor);
    const reading = await readHere();
    // Sessions with no machine on record run where the server runs.
    const sessionsWorking = (await agentSessionService.findLive()).filter(
      (s) => s.state === 'working' && (s.machine_id === null || s.machine_id === machine.id),
    ).length;
    const row = await nodeLoadService.create(
      { machine_id: machine.id, ...reading, sessionsWorking },
      actor,
    );
    for (const told of readHandlers) told();
    return row;
  },

  /** Each node with its newest reading. */
  async standing(): Promise<NodeLoadView[]> {
    return (await nodeLoadService.findLatest()).map(({ load, name }) => ({
      machine_id: load.machine_id,
      name,
      cores: load.cores,
      loadPercent: load.loadPercent,
      memoryTotalMb: load.memoryTotalMb,
      memoryAvailableMb: load.memoryAvailableMb,
      sessionsWorking: load.sessionsWorking,
      readAt: load.createdAt,
    }));
  },
};
