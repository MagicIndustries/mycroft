import { type ChildProcess, spawn } from 'node:child_process';
import { platform } from 'node:os';
import { defineConsumer } from '@hodor/core';
import { readNodeSettings } from '@app/shared/setting/nodeSettings.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { settingService } from '../setting/setting.service.js';
import { shouldHold } from './keepAwake.js';
import { nodeService } from './node.service.js';

// Holds this machine awake while sessions are working on it, when the
// operator has switched that on (the app-wide setting node.keepAwake; off
// until they do). See keepAwake.ts for the rule and why it exists.
//
// How: macOS's own `caffeinate`, kept running for as long as the machine
// should stay awake and stopped when it need not. It asks for no idle sleep
// and, on mains power, no sleep at all; it changes no setting of the machine
// and ends with this process. A closed lid still sleeps the machine. Linux is
// not done: nothing there has needed it yet.

// PLACEHOLDER, not measured: how often the question is asked again. It has to
// be shorter than the machine's own idle timer, which on ursa is one minute.
const CHECK_MS = 20_000;
// The question is also asked the moment a session starts working. On
// 2026-12-21 a session started during a 45-second dark wake, and the machine
// took a maintenance sleep 38 seconds later, before the next check: its tool
// call waited 16 minutes. Claude Code's own hold (caffeinate -i) does not stop
// a maintenance sleep; this one (-s, on mains power) does.
let registered = false;

let timer: NodeJS.Timeout | null = null;
let holding: ChildProcess | null = null;
let lastWorkedAt: number | null = null;

function hold(): void {
  if (holding) return;
  const child = spawn('caffeinate', ['-i', '-s'], { stdio: 'ignore' });
  child.on('exit', () => {
    if (holding === child) holding = null;
  });
  child.on('error', () => {
    if (holding === child) holding = null;
  });
  holding = child;
}

function release(): void {
  holding?.kill();
  holding = null;
}

export const keepAwake = defineConsumer({
  name: 'node-keep-awake',
  describe:
    'Holds this machine awake while sessions are working on it, when the node.keepAwake setting is on.',
  phase: 'afterListen',
  longRunning: true,
  start: async ({ log, signal }) => {
    if (platform() !== 'darwin') return;
    const { user_id } = await authService.seedSystem();
    const system = { id: user_id, can: () => true, isSystem: true };
    const look = async () => {
      try {
        const machine = await nodeService.here(system);
        const working = (await agentSessionService.findLive()).filter(
          (s) => s.state === 'working' && (s.machine_id === null || s.machine_id === machine.id),
        ).length;
        const now = Date.now();
        if (working > 0) lastWorkedAt = now;
        const { keepAwake: on } = readNodeSettings(await settingService.forUser());
        const want = shouldHold({ on, working, lastWorkedAt, now });
        if (want && !holding) {
          hold();
          log.info({ working }, 'holding this machine awake while sessions work');
        } else if (!want && holding) {
          release();
          log.info('no longer holding this machine awake');
        }
      } catch (error) {
        log.warn({ err: error }, 'could not decide whether to hold this machine awake');
      }
    };
    timer = setInterval(() => void look(), CHECK_MS);
    if (!registered) {
      registered = true;
      agentSessionService.onStartedWorking(() => {
        if (timer) void look();
      });
    }
    signal.addEventListener('abort', () => {
      if (timer) clearInterval(timer);
      release();
    });
    await look();
  },
  stop: () => {
    if (timer) clearInterval(timer);
    timer = null;
    release();
  },
});
