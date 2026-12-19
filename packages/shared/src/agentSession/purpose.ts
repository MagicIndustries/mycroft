import { AGENT_PURPOSE, type AgentPurpose, type AgentStartedBy } from './agentSession.constants.js';
import type { ThreadOrigin } from '../thread/thread.constants.js';

// What an agent or a thread is for, and how that is shown. Each purpose has a
// mark as well as a word, so it still reads where colour does not.

export const PURPOSE_MARK: Record<AgentPurpose, string> = {
  research: '◇',
  plan: '▤',
  build: '■',
  test: '✓',
  review: '◎',
  attack: '✕',
  judge: '⚖',
  coordinate: '◆',
};

/** What each purpose means, in a line: shown on hover, and given to a model that has to choose one. */
export const PURPOSE_MEANS: Record<AgentPurpose, string> = {
  research: 'finding something out; nothing is changed',
  plan: 'working out what to do and in what order',
  build: 'making or changing the thing itself',
  test: 'running or writing checks on work already made',
  review: 'reading work already made and saying what is wrong with it',
  attack: 'trying to break work already made',
  judge: 'choosing between attempts, or ruling on a disagreement',
  coordinate: 'handing parts of the work out and fitting the results together',
};

/** A word someone typed or a model gave, as a purpose; null when it is not one. */
export function readPurpose(word: unknown): AgentPurpose | null {
  if (typeof word !== 'string') return null;
  const wanted = word.trim().toLowerCase();
  return AGENT_PURPOSE.find((p) => p === wanted) ?? null;
}

// The kinds of helper Claude Code ships whose name says what they are for. A
// kind not listed here says nothing about its purpose, and is shown with none.
const HELPER_PURPOSE: Record<string, AgentPurpose> = {
  explore: 'research',
  plan: 'plan',
  'claude-code-guide': 'research',
  'web-fetch': 'research',
};

/** What a helper is for, from the kind of agent the session asked for; null when the kind does not say. */
export const helperPurpose = (type: string | null): AgentPurpose | null =>
  (type === null ? undefined : HELPER_PURPOSE[type.toLowerCase()]) ?? null;

/** What started a session, in words; `parent` is the title of the session it sits under. */
export function startedByWords(by: AgentStartedBy | null, parent: string | null): string | null {
  if (by === 'operator') return 'started by you';
  if (by === 'mycroft') return 'started by Mycroft';
  if (by === 'session') return parent ? `asked for by ${parent}` : 'asked for by another session';
  return null;
}

/** Where a thread came from, in words; `session` is the title of the one that split it out. */
export function originWords(origin: ThreadOrigin | null, session: string | null): string | null {
  if (origin === 'typed') return 'a thought of yours';
  if (origin === 'agent') return session ? `split out by ${session}` : 'split out by a session';
  if (origin === 'mycroft') return "Mycroft's own";
  return null;
}
