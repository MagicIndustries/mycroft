import { execFile } from 'node:child_process';
import { lstat, mkdir, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { mycroftHome } from '../home.js';

// The Claude Code CLI on this machine. This is the part that moves to the
// per-machine node daemon once sessions run on more than one machine: the
// control plane decides, the machine that owns the session acts.

const run = promisify(execFile);

// An account other than this machine's default login has a login folder of
// its own (CLAUDE_CONFIG_DIR). Tried 2026-12-26 (Claude Code 2.1.358): a
// background session started under a folder is listed, logged and stopped
// only under that same folder, and its transcript is written there. So every
// call about a session is made under its account's folder, and the listing
// asks every folder.
const under = (configDir: string | null | undefined) =>
  configDir ? { env: { ...process.env, CLAUDE_CONFIG_DIR: configDir } } : {};

// What Mycroft reads of a session (transcripts for usage, the notes a session
// keeps) is under ~/.claude/projects. A login folder's own `projects` is made a
// link to that one, so all of it stays in one place whichever account ran the
// session; sessions write one file each, named by their id, so nothing clashes.
const linked = new Set<string>();
async function shareProjects(configDir: string): Promise<void> {
  if (linked.has(configDir)) return;
  const main = join(homedir(), '.claude', 'projects');
  const own = join(configDir, 'projects');
  const found = await lstat(own).catch(() => null);
  if (!found?.isSymbolicLink()) {
    if (found) {
      // A folder Claude Code made before the link: its contents move across.
      for (const name of await readdir(own)) {
        const target = join(main, name);
        if (!(await lstat(target).catch(() => null))) await rename(join(own, name), target);
      }
      await rm(own, { recursive: true, force: true });
    }
    await mkdir(main, { recursive: true });
    await symlink(main, own);
  }
  linked.add(configDir);
}

/**
 * Further plugin folders every session is given, beside Mycroft's own:
 * MYCROFT_EXTRA_PLUGIN_DIRS, paths separated by ":". Unset, a session gets
 * Mycroft's plugin alone. An instance sets it to try a set of skills (the
 * test instance carries Matt Pocock's) without the main one loading them.
 */
export function extraPluginArgs(value = process.env['MYCROFT_EXTRA_PLUGIN_DIRS']): string[] {
  return (value ?? '')
    .split(':')
    .map((dir) => dir.trim())
    .filter(Boolean)
    .flatMap((dir) => ['--plugin-dir', dir]);
}

/** The operator's own user-level skills (~/.claude/skills), each switched off. */
async function userSkillsOff(): Promise<Record<string, string>> {
  try {
    const names = await readdir(join(homedir(), '.claude', 'skills'), { withFileTypes: true });
    return Object.fromEntries(
      names.filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => [d.name, 'off']),
    );
  } catch {
    return {};
  }
}

// The settings every session Mycroft starts is given: the operator's file
// (MYCROFT_CLAUDE_SETTINGS) when there is one, with a status line command
// added. The status line is how a session reports its account's usage (see
// the plugin's bin/statusline.sh). Written to a file of Mycroft's own, since
// the command's path depends on where the plugin is on this machine.
async function sessionSettings(pluginDir: string): Promise<string> {
  const base = process.env['MYCROFT_CLAUDE_SETTINGS'];
  let settings: Record<string, unknown> = {};
  if (base) {
    try {
      settings = JSON.parse(await readFile(base, 'utf8')) as Record<string, unknown>;
    } catch {
      // An unreadable file is the same as none: the session still starts.
    }
  }
  settings['statusLine'] = { type: 'command', command: join(pluginDir, 'bin', 'statusline.sh') };
  // Mycroft gives each thread its own worktree and manages it. Claude Code's
  // EnterWorktree would make another inside it, and a background session that
  // asks permission for it waits at a prompt nobody sees (twice in workload
  // runs, 2026-12-20 and 21). Denied, the session is told so at once and
  // carries on in the worktree it has. The operator agreed, 2026-12-21.
  const permissions = (settings['permissions'] as Record<string, unknown> | undefined) ?? {};
  const deny = Array.isArray(permissions['deny']) ? (permissions['deny'] as string[]) : [];
  settings['permissions'] = { ...permissions, deny: [...new Set([...deny, 'EnterWorktree'])] };
  // A lean start. A session otherwise loads everything the operator's own
  // Claude Code has: the skills and plugins of their claude.ai account, its
  // connectors (Claude Docs, Figma and the like) and their user-level skills,
  // listed in every session's opening context whether or not the work wants
  // them. A repo's own skills, and Mycroft's plugin, are not touched. What a
  // session needs beyond its repo it asks Mycroft for. A key the operator's
  // file sets itself is left as they set it.
  // Keys from code.claude.com/docs (settings, skills, mcp), read 2026-12-21.
  settings['syncClaudeAiSkills'] ??= false;
  settings['syncClaudeAiPlugins'] ??= false;
  settings['disableClaudeAiConnectors'] ??= true;
  // Claude Code's own bundled skills (/loop, /schedule, /code-review and the
  // rest): a session that needs one asks for it like anything else.
  settings['disableBundledSkills'] ??= true;
  settings['skillOverrides'] = {
    ...(await userSkillsOff()),
    ...((settings['skillOverrides'] as Record<string, string> | undefined) ?? {}),
  };
  // A session's hooks, status line and bus tools find Mycroft through its
  // home folder, and every session is told which, always. Background sessions
  // are started by one Claude Code process shared by everything on the
  // machine, and a session not told takes that process's environment: whoever
  // started it first. On 2026-12-21 a test instance's trial started it, and
  // for an hour the main instance's sessions reported to the test instance.
  settings['env'] = {
    ...((settings['env'] as Record<string, string> | undefined) ?? {}),
    MYCROFT_HOME: mycroftHome(),
  };
  const dir = mycroftHome();
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'session-settings.json');
  await writeFile(file, JSON.stringify(settings, null, 2));
  return file;
}

export interface ClaudeAgent {
  sessionId: string;
  name?: string;
  kind?: string;
  /** Its process. A background session listed without one has none (see listed.ts). */
  pid?: number;
  // What Claude Code says the session is doing, as seen in its own listing on
  // 2026-12-19 (the words are not documented): status busy / waiting / idle,
  // and for a background session state blocked / done.
  status?: string;
  state?: string;
  /** The login folder it was listed under; absent for this machine's default login. */
  configDir?: string;
}

export interface ClaudeLogin {
  email: string;
  organisation: string | null;
  /** The plan as Claude Code names it, such as max_5x. */
  plan: string | null;
}

export const claudeCode = {
  /**
   * What this machine's Claude Code is signed in as, from `claude auth status`;
   * null when it is not signed in to a subscription or the CLI is unavailable.
   * The fields beyond the documented ones (email, orgName, planTier) are read
   * as they were seen on 2026-12-19.
   */
  async login(): Promise<ClaudeLogin | null> {
    try {
      const { stdout } = await run('claude', ['auth', 'status'], { timeout: 10_000 });
      const status = JSON.parse(stdout) as Record<string, unknown>;
      const text = (key: string) =>
        typeof status[key] === 'string' ? (status[key] as string) : null;
      const email = text('email');
      if (!email) return null;
      return {
        email,
        organisation: text('orgName'),
        plan: text('planTier') ?? text('subscriptionType'),
      };
    } catch {
      return null;
    }
  },

  /**
   * Sessions Claude Code knows about on this machine, under the default login
   * and each login folder given; empty for a folder whose listing fails.
   */
  async agents(configDirs: string[] = []): Promise<ClaudeAgent[]> {
    const lists = await Promise.all(
      [null, ...new Set(configDirs)].map(async (configDir) => {
        try {
          const { stdout } = await run('claude', ['agents', '--json'], {
            timeout: 10_000,
            ...under(configDir),
          });
          const listed = JSON.parse(stdout) as ClaudeAgent[];
          return configDir ? listed.map((a) => ({ ...a, configDir })) : listed;
        } catch {
          return [];
        }
      }),
    );
    return lists.flat();
  },

  /** Stop a background session's process. A session started in a terminal is not ours to stop. */
  async stop(externalId: string, configDir: string | null = null): Promise<boolean> {
    const agent = (await this.agents(configDir ? [configDir] : [])).find(
      (a) => a.sessionId === externalId,
    );
    if (agent?.kind !== 'background') return false;
    try {
      await run('claude', ['stop', externalId.slice(0, 8)], {
        timeout: 20_000,
        ...under(agent.configDir),
      });
      return true;
    } catch {
      return false;
    }
  },

  /** Start a new background session in a folder, on the bus. */
  async start(input: {
    cwd: string;
    title: string;
    prompt: string;
    model?: string;
    /** Claude Code's --permission-mode; absent leaves it to Claude Code's own setting. */
    permissionMode?: string;
    /** A file of rules to work under, added to the end of Claude Code's own system prompt. */
    rulesFile?: string;
    /** The account's login folder; absent runs it on this machine's default login. */
    configDir?: string | null;
  }) {
    const pluginDir = process.env['MYCROFT_CLAUDE_PLUGIN_DIR'];
    if (!pluginDir) return { ok: false, out: 'MYCROFT_CLAUDE_PLUGIN_DIR is not set' };
    const settings = await sessionSettings(pluginDir);
    try {
      if (input.configDir) await shareProjects(input.configDir);
      const { stdout } = await run(
        'claude',
        [
          '--bg',
          input.prompt,
          '--name',
          input.title,
          ...(input.model ? ['--model', input.model] : []),
          ...(input.permissionMode ? ['--permission-mode', input.permissionMode] : []),
          ...(input.rulesFile ? ['--append-system-prompt-file', input.rulesFile] : []),
          // Claude in Chrome drives the operator's own browser, signed in as
          // them: never part of a session unless it is asked for and granted.
          '--no-chrome',
          '--plugin-dir',
          pluginDir,
          ...extraPluginArgs(),
          '--settings',
          settings,
        ],
        { cwd: input.cwd, ...under(input.configDir) },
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
  async resume(input: {
    externalId: string;
    cwd: string;
    title: string;
    prompt: string;
    permissionMode?: string;
    rulesFile?: string;
    /** The login folder it was started under: a session resumes on its own account. */
    configDir?: string | null;
  }) {
    const pluginDir = process.env['MYCROFT_CLAUDE_PLUGIN_DIR'];
    if (!pluginDir) return { ok: false, out: 'MYCROFT_CLAUDE_PLUGIN_DIR is not set' };
    try {
      await run('claude', ['stop', input.externalId.slice(0, 8)], {
        cwd: input.cwd,
        ...under(input.configDir),
      }).catch(() => undefined);
      const { stdout } = await run(
        'claude',
        [
          '--resume',
          input.externalId,
          '--bg',
          input.prompt,
          '--name',
          input.title,
          ...(input.permissionMode ? ['--permission-mode', input.permissionMode] : []),
          ...(input.rulesFile ? ['--append-system-prompt-file', input.rulesFile] : []),
          '--no-chrome',
          '--plugin-dir',
          pluginDir,
          ...extraPluginArgs(),
          // The same settings it was started with, so it keeps reporting usage.
          '--settings',
          await sessionSettings(pluginDir),
        ],
        { cwd: input.cwd, ...under(input.configDir) },
      );
      return { ok: true, out: stdout.trim() };
    } catch (error) {
      return { ok: false, out: error instanceof Error ? error.message : String(error) };
    }
  },
};
