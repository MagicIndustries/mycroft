import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// The Claude Code CLI on this machine. This is the part that moves to the
// per-machine node daemon once sessions run on more than one machine: the
// control plane decides, the machine that owns the session acts.

const run = promisify(execFile);

export interface ClaudeAgent {
  sessionId: string;
  name?: string;
  kind?: string;
}

export const claudeCode = {
  /** Sessions Claude Code knows about on this machine; empty when the CLI is unavailable. */
  async agents(): Promise<ClaudeAgent[]> {
    try {
      const { stdout } = await run('claude', ['agents', '--json'], { timeout: 10_000 });
      return JSON.parse(stdout) as ClaudeAgent[];
    } catch {
      return [];
    }
  },

  /** Start a new background session in a folder, on the bus. */
  async start(input: { cwd: string; title: string; prompt: string; model?: string }) {
    const pluginDir = process.env['MYCROFT_CLAUDE_PLUGIN_DIR'];
    if (!pluginDir) return { ok: false, out: 'MYCROFT_CLAUDE_PLUGIN_DIR is not set' };
    const settings = process.env['MYCROFT_CLAUDE_SETTINGS'];
    try {
      const { stdout } = await run(
        'claude',
        [
          '--bg',
          input.prompt,
          '--name',
          input.title,
          ...(input.model ? ['--model', input.model] : []),
          '--plugin-dir',
          pluginDir,
          ...(settings ? ['--settings', settings] : []),
        ],
        { cwd: input.cwd },
      );
      return { ok: true, out: stdout.trim() };
    } catch (error) {
      const detail = error as { stderr?: string; stdout?: string; message?: string };
      return {
        ok: false,
        out: (detail.stderr || detail.stdout || detail.message || String(error)).trim(),
      };
    }
  },

  /**
   * Restart an idle background session with a new prompt. Claude Code gives the
   * resumed session a NEW session id, so the caller matches it back up by name.
   */
  async resume(input: { externalId: string; cwd: string; title: string; prompt: string }) {
    const pluginDir = process.env['MYCROFT_CLAUDE_PLUGIN_DIR'];
    if (!pluginDir) return { ok: false, out: 'MYCROFT_CLAUDE_PLUGIN_DIR is not set' };
    try {
      await run('claude', ['stop', input.externalId.slice(0, 8)], { cwd: input.cwd }).catch(
        () => undefined,
      );
      const { stdout } = await run(
        'claude',
        [
          '--resume',
          input.externalId,
          '--bg',
          input.prompt,
          '--name',
          input.title,
          '--plugin-dir',
          pluginDir,
        ],
        { cwd: input.cwd },
      );
      return { ok: true, out: stdout.trim() };
    } catch (error) {
      return { ok: false, out: error instanceof Error ? error.message : String(error) };
    }
  },
};
