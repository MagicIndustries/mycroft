import { webUrlOf } from '@app/shared/gitLinks.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentSessionNeeds } from '@app/shared/agentSession/agentSession.constants.js';

// A handover is what a person needs to pick a session back up: where the work
// stands, and what it wants from them. It is put together from what is already
// on record when a turn ends (the session's last words, the last thing it was
// asked, and what git says changed), so it costs no model call. A session may
// also leave a line of its own with the note_progress tool, written inside a
// turn it was running anyway.

const run = promisify(execFile);

/** Facts gathered about a session's work without asking a model. */
export interface HandoverFacts {
  /** The last thing a person asked it, cut short. */
  lastAsk: string | null;
  /** The first line of what it last said, cut short. */
  lastSaid: string | null;
  /** Git, when its folder is a repository. */
  branch: string | null;
  /** The repo's page on the web, from its remote; null when it has none that can be read. */
  repoUrl?: string | null;
  /** Commits made in its folder since the session began, newest first. */
  commits: string[];
  /** Files changed and not committed; null when the folder is not a repository. */
  uncommitted: number | null;
}

// How much of a prompt or a reply is kept for a card. A display length, chosen
// to fit a line or two; not a tuned figure.
const LINE = 200;
// The most commits listed in a handover; the count beyond it is not shown.
const COMMITS = 5;

const clip = (text: string) => (text.length > LINE ? `${text.slice(0, LINE - 1)}…` : text);

/** Text with fenced code removed: code is full of question marks that are not questions. */
const prose = (text: string) => text.replace(/```[\s\S]*?```/g, ' ');

/** The first line of a reply that says something. */
export function firstLine(text: string | null | undefined): string | null {
  const line = prose(text ?? '')
    .split('\n')
    .map((l) => l.replace(/^[#>*\-\s]+/, '').trim())
    .find((l) => l.length > 0);
  return line ? clip(line) : null;
}

/**
 * What a finished turn wants from the operator, read off its last words.
 *
 * This is a rule, not a judgement: a turn that failed needs a look; one whose
 * closing paragraph asks something needs an answer; anything else needs
 * nothing. It will miss a question phrased as a statement and catch a
 * rhetorical one, which is the price of not asking a model.
 */
export function needsFrom(input: { reply: string | null | undefined; failed: boolean }): {
  needs: AgentSessionNeeds;
  needsNote: string | null;
} {
  if (input.failed) return { needs: 'failure', needsNote: firstLine(input.reply) };
  const paragraphs = prose(input.reply ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const closing = paragraphs.at(-1) ?? '';
  if (!closing.includes('?')) return { needs: 'nothing', needsNote: null };
  // The question itself: the last sentence that ends in a question mark. A
  // sentence ends at punctuation followed by a space, so "tsconfig.json?" is
  // not cut at its dot.
  const asked = closing
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.trim().endsWith('?'))
    .at(-1)
    ?.trim();
  return { needs: 'question', needsNote: clip(asked || closing) };
}

/**
 * What a turn that ends on a question shows the operator as its card: the
 * closing paragraph, with the list just above it when it reads off that list
 * ("Which do you want: A, B or C?"). Null when the turn asks nothing.
 */
export function askedInReply(reply: string | null | undefined): string | null {
  const paragraphs = prose(reply ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const closing = paragraphs.at(-1) ?? '';
  if (!closing.includes('?')) return null;
  const before = paragraphs.at(-2) ?? '';
  const listed = /^\s*([-*]|\d+[.)]|[A-Za-z][.)]|\*\*[A-Za-z0-9]+[.):]\*\*)\s/m.test(before);
  const text = listed && paragraphs.length > 1 ? `${before}\n\n${closing}` : closing;
  return text.length > 3_000 ? `${text.slice(0, 2_999)}…` : text;
}

/** Two askings of one question, whatever the spacing, case or emphasis. */
export function sameQuestion(a: string, b: string): boolean {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[*_`#>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  return norm(a) === norm(b);
}

async function git(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['-C', cwd, ...args], { timeout: 5_000 });
    return stdout.trim();
  } catch {
    return null;
  }
}

/** What git says about a folder since a moment in time; all empty when it is not a repository. */
export async function gitFacts(
  cwd: string,
  since: Date,
): Promise<Pick<HandoverFacts, 'branch' | 'commits' | 'uncommitted' | 'repoUrl'>> {
  const branch = cwd ? await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']) : null;
  if (branch === null) return { branch: null, repoUrl: null, commits: [], uncommitted: null };
  const remote = await git(cwd, ['remote', 'get-url', 'origin']);
  const log = await git(cwd, [
    'log',
    `--since=${since.toISOString()}`,
    `-n${COMMITS}`,
    '--format=%h %s',
  ]);
  const status = await git(cwd, ['status', '--porcelain']);
  return {
    branch,
    repoUrl: webUrlOf(remote),
    commits: log ? log.split('\n').filter(Boolean) : [],
    uncommitted: status === null ? null : status.split('\n').filter(Boolean).length,
  };
}

export const clipLine = clip;
