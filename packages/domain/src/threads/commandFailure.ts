import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// A command Mycroft runs itself (gh, git) that failed: what was run and what
// it said, kept with the record of the failure (the operator, 2026-12-30:
// thread 300's pull request could not be opened and all Mycroft had on record
// was "gh pr create failed").

const run = promisify(execFile);

/** GitHub's limit on a pull request's description, in characters. */
export const PR_BODY_MAX = 65_536;

// PLACEHOLDER, not measured: how much of a command's error is kept on the
// record. Room for a few lines of gh or git output; replace with the longest
// error seen that was still worth reading whole.
const ERROR_KEPT = 1000;

const quoted = (arg: string) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : JSON.stringify(arg));

/** The command as it would be typed, with a long --body left out and its length given. */
export function shownCommand(command: string, args: readonly string[]): string {
  const shown = args.map((arg, i) =>
    args[i - 1] === '--body' ? `<${arg.length} characters>` : quoted(arg),
  );
  return [command, ...shown].join(' ');
}

/** What a failed command said: its error output, else why it never answered. */
export function errorText(error: unknown, timeoutMs: number): string {
  const e = (error ?? {}) as {
    stderr?: unknown;
    stdout?: unknown;
    message?: unknown;
    killed?: unknown;
    code?: unknown;
  };
  const said = [e.stderr, e.stdout]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .find((s) => s !== '');
  if (said) return said.slice(0, ERROR_KEPT);
  if (e.killed === true) return `no answer within ${Math.round(timeoutMs / 1000)} seconds`;
  if (e.code === 'ENOENT')
    return 'the command is not installed, or not on the PATH of the Mycroft server';
  return (typeof e.message === 'string' ? e.message : String(error)).slice(0, ERROR_KEPT);
}

/** The failure in a line or two: the error, then the command. */
export const failureText = (command: string, error: string) => `${error}\nCommand: ${command}`;

/** A description that GitHub will take: cut to its limit, saying so. */
export function prBody(body: string, more: string): string {
  if (body.length <= PR_BODY_MAX) return body;
  const note = `\n\n(Cut short to fit GitHub's limit. ${more})`;
  return `${body.slice(0, PR_BODY_MAX - note.length)}${note}`;
}

/** Run a command; on failure, say what was run and what it said. */
export async function attempt(
  command: string,
  args: string[],
  options: { cwd?: string; timeout: number; maxBuffer?: number },
): Promise<{ out: string } | { failed: string }> {
  try {
    const { stdout } = await run(command, args, options);
    return { out: stdout.trim() };
  } catch (error) {
    return {
      failed: failureText(shownCommand(command, args), errorText(error, options.timeout)),
    };
  }
}
