/**
 * Who a prompt handed to a session came from. Claude Code reports everything
 * that starts a turn through the same hook, whether a person typed it or the
 * harness wrote it, so the words themselves have to say which.
 *
 * - `mail`: a message Mycroft delivered from the bus.
 * - `helper`: a sub-agent's result handed back to its session.
 * - `harness`: a notice Claude Code wrote itself (a background task or a
 *   Monitor finishing, a system reminder).
 * - `typed`: anything else, which is what a person asked for.
 */
export type PromptKind = 'typed' | 'mail' | 'helper' | 'harness';

const HARNESS_TAGS = ['<task-notification', '<system-reminder', '<local-command-'];

export function promptKind(prompt: string): PromptKind {
  const text = prompt.trimStart();
  if (text.startsWith('<mycroft-message')) return 'mail';
  if (text.startsWith('<agent-message')) return 'helper';
  if (HARNESS_TAGS.some((tag) => text.startsWith(tag))) return 'harness';
  return 'typed';
}

/** The one-line summary a harness notice carries, if it has one. */
export function harnessNotice(prompt: string): string {
  const summary = /<summary>([\s\S]*?)<\/summary>/.exec(prompt)?.[1]?.trim();
  return summary
    ? `Claude Code told the session: ${summary}`
    : 'Claude Code sent the session a notice';
}
