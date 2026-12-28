import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createSystemActor, type Actor } from '@hodor/core';
import type { OwnCallJob } from '@app/shared/ownCall/ownCall.constants.js';
import { authService } from '../auth/auth.service.js';
import { NO_USE, readCall, type CallUse } from './callUse.js';
import { currentThread } from './context.js';
import { ownCallService } from './ownCall.service.js';

// The one way Mycroft asks a Claude model something for itself: naming a
// thread, choosing a model, reading a line typed to it, ruling on a conflict,
// checking a risky action. Claude Code's print mode, on the machine's Claude
// Code login like every session, with no tools, no project settings and
// nothing saved, and an answer in a set shape.
//
// Every call is recorded (own_call) with the tokens it used, whether or not it
// worked: these calls come out of the same account limits as the sessions do,
// and before this they were counted nowhere.

/**
 * Run a command and collect its output, giving up at the timeout however the
 * command behaves. execFile's own timeout only signalled `claude`, and waited
 * on as long as anything it had started kept its output open: a risk check
 * waited 17 minutes on a 90-second timeout (thread 191, 2026-12-27). Here the
 * whole process group is stopped and the call fails at once. Its input is
 * closed, so `claude -p` does not wait three seconds for input first, as every
 * call did.
 */
export function run(
  file: string,
  args: string[],
  options: { cwd: string; timeout: number; maxBuffer: number },
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: options.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    let stdout = '';
    let stderr = '';
    let done = false;
    const finish = (error: (Error & { stdout?: string; stderr?: string }) | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (error) reject(Object.assign(error, { stdout, stderr }));
      else resolve({ stdout, stderr });
    };
    const stop = (signal: NodeJS.Signals) => {
      try {
        if (child.pid) process.kill(-child.pid, signal);
      } catch {
        // Already gone.
      }
    };
    const timer = setTimeout(() => {
      stop('SIGTERM');
      setTimeout(() => stop('SIGKILL'), 2_000).unref();
      finish(new Error(`Timed out after ${Math.round(options.timeout / 1000)} s`));
    }, options.timeout);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
      if (stdout.length > options.maxBuffer) {
        stop('SIGKILL');
        finish(new Error('Output too large'));
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code) =>
      finish(code === 0 ? null : new Error(`Command failed (exit ${code}): ${stderr.slice(-500)}`)),
    );
  });
}

// The tools a call given folders to read has: reading only, nothing that runs
// a command or writes (tried 2026-12-29: with these allowed and Bash not, a
// command the model tried was refused and nothing was written).
const READ_TOOLS = ['Read', 'Grep', 'Glob'];

// Room for the largest answers asked for so far (rules read out of a long file).
const MAX_BUFFER = 32 * 1024 * 1024;

export interface Ask {
  /** Which of Mycroft's jobs the call is for. */
  job: OwnCallJob;
  /** A Claude Code model alias or name. */
  model: string;
  system: string;
  prompt: string;
  /** The JSON schema the answer must fit. */
  schema: object;
  timeoutMs: number;
  /**
   * Folders the model may read, with Read, Grep and Glob only, for a question
   * too large to put in the prompt (the done gate's reviewer). Without it the
   * call has no tools at all.
   */
  read?: string[];
}

export type Asked =
  | { ok: true; answer: unknown; use: CallUse; counted: boolean }
  | { ok: false; out: string };

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

async function record(ask: Ask, ms: number, use: CallUse, error: string | null): Promise<void> {
  try {
    await ownCallService.create(
      {
        job: ask.job,
        model: ask.model,
        ok: error === null,
        durationMs: ms,
        tokensInput: use.input,
        tokensCacheWrite: use.cacheWrite,
        tokensCacheRead: use.cacheRead,
        tokensOutput: use.output,
        costMicros: use.costMicros,
        error,
        thread_id: currentThread(),
      },
      await systemActor(),
    );
  } catch (failure) {
    // The call's answer matters more than the count of it: a record that
    // cannot be written is said in the log and the answer still goes back.
    console.error('own call not recorded', ask.job, failure);
  }
}

export async function askClaude(ask: Ask): Promise<Asked> {
  const started = Date.now();
  try {
    const { stdout } = await run(
      'claude',
      [
        '-p',
        ask.prompt,
        '--model',
        ask.model,
        ...(ask.read && ask.read.length > 0
          ? [
              '--tools',
              READ_TOOLS.join(','),
              '--allowedTools',
              ...READ_TOOLS,
              '--add-dir',
              ...ask.read,
            ]
          : ['--tools', '']),
        '--strict-mcp-config',
        '--no-session-persistence',
        '--setting-sources',
        '',
        '--system-prompt',
        ask.system,
        '--output-format',
        'json',
        '--json-schema',
        JSON.stringify(ask.schema),
      ],
      { cwd: tmpdir(), timeout: ask.timeoutMs, maxBuffer: MAX_BUFFER },
    );
    const read = readCall(stdout);
    await record(ask, Date.now() - started, read.use, null);
    return { ok: true, ...read };
  } catch (error) {
    const detail = error as { stderr?: string; stdout?: string; message?: string };
    const out = (detail.stderr || detail.stdout || detail.message || String(error)).trim();
    // A call that failed may still have used tokens (a timeout after the
    // model answered); print mode does not say, so none are counted.
    await record(ask, Date.now() - started, NO_USE, out.slice(0, 2000));
    return { ok: false, out };
  }
}
