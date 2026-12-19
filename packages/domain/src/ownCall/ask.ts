import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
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

const run = promisify(execFile);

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
        '--tools',
        '',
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
