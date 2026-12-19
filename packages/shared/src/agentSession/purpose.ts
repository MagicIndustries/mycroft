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
  challenge: '✕',
  arbitrate: '⚖',
  analyze: '◈',
  introspect: '↻',
  operate: '⚙',
  coordinate: '◆',
};

/**
 * What an agent doing each kind of work is called. Coder, devops and the names
 * from "automated tester" down to "introspector" are the operator's own
 * (2026-12-19); researcher, planner and coordinator follow the same pattern.
 */
export const PURPOSE_ROLE: Record<AgentPurpose, string> = {
  research: 'researcher',
  plan: 'planner',
  build: 'coder',
  test: 'automated tester',
  review: 'expert reviewer',
  challenge: 'adversary',
  arbitrate: 'arbiter',
  analyze: 'analyzer',
  introspect: 'introspector',
  operate: 'devops',
  coordinate: 'coordinator',
};

/** What each purpose means, in a line: shown on hover, and given to a model that has to choose one. */
export const PURPOSE_MEANS: Record<AgentPurpose, string> = {
  research: 'finding something out; nothing is changed',
  plan: 'working out what to do and in what order',
  build: 'making or changing the thing itself',
  test: 'running tests on work already made, or writing them',
  review: 'checking work for architectural issues, the framework laws and best practice',
  challenge:
    'challenging or checking work as an adversary, or offering another approach, to reach the right outcome',
  arbitrate: 'working out a decision on a clash or conflict',
  analyze: 'evaluating something, such as a prompt or whether a thread should split',
  introspect: "working on Mycroft's own improvement, such as evaluating its prompts",
  operate: 'deploying, releasing, and running or changing infrastructure',
  coordinate: 'handing parts of the work out and fitting the results together',
};

/**
 * The purposes whose result is what the agent reports, not a change to a repo.
 * A researcher once committed its write-up to a branch the operator had not
 * expected to exist (2026-12-19), so an agent of one of these is told to leave
 * repos alone. Testing writes tests, introspection changes Mycroft's own
 * prompts, and coordinating hands work out, so those are not here.
 */
const REPORTS_ONLY: ReadonlySet<AgentPurpose> = new Set([
  'research',
  'plan',
  'review',
  'challenge',
  'arbitrate',
  'analyze',
]);

/**
 * What an agent is told about touching repos, from what its thread is for;
 * null when the purpose is one that changes things, or is not known. It is an
 * instruction, not a lock: nothing yet stops a session that ignores it.
 */
export function repoRule(purpose: AgentPurpose | null): string | null {
  if (purpose === null || !REPORTS_ONLY.has(purpose)) return null;
  return `This thread is for ${PURPOSE_MEANS[purpose]}. Its result is what you report: do not change, commit to or push any repo, and make no branch, unless the ask itself says to put something in one. If the ask does, say in your report which repo and branch it went to and the commit.`;
}

/** A word someone typed or a model gave, as a purpose; null when it is not one. */
export function readPurpose(word: unknown): AgentPurpose | null {
  if (typeof word !== 'string') return null;
  const wanted = word.trim().toLowerCase();
  // Either the work or the name of the agent that does it: "challenge" or "adversary".
  return AGENT_PURPOSE.find((p) => p === wanted || PURPOSE_ROLE[p] === wanted) ?? null;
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
