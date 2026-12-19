// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the agentSession table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

// claude_code: a stock Claude Code session Mycroft manages. native: a session
// run by Mycroft's own harness against a model served over an API.
export const AGENT_SESSION_KIND = ['claude_code', 'native'] as const;
export type AgentSessionKind = (typeof AGENT_SESSION_KIND)[number];

export const AGENT_SESSION_LAUNCH = ['background', 'interactive', 'unknown'] as const;
export type AgentSessionLaunch = (typeof AGENT_SESSION_LAUNCH)[number];

// What a session wants from the operator. 'permission' is blocked until a
// person allows something; 'question' and 'failure' are waiting on a reply or
// a look. Anything else a session does is status, not a call on attention.
export const AGENT_SESSION_NEEDS = ['nothing', 'question', 'permission', 'failure'] as const;
export type AgentSessionNeeds = (typeof AGENT_SESSION_NEEDS)[number];

export const AGENT_SESSION_STATE = ['working', 'idle', 'held', 'ended'] as const;
export type AgentSessionState = (typeof AGENT_SESSION_STATE)[number];

// What an agent is for. Said when it is started, by whatever started it, and
// shown wherever the agent is; null on a record means nobody has said. The
// operator's names for the agents that do each are in purpose.ts: an agent that
// challenges work is an adversary, one that arbitrates is an arbiter, and so
// on. "Judge" is not one of these: it is the router's chooser of models only.
export const AGENT_PURPOSE = [
  'research',
  'plan',
  'build',
  'test',
  'review',
  'challenge',
  'arbitrate',
  'analyze',
  'introspect',
  'operate',
  'coordinate',
] as const;
export type AgentPurpose = (typeof AGENT_PURPOSE)[number];

// What started a session. `operator`: by hand, in a terminal or from the
// console's start form. `mycroft`: for a thread the operator typed. `session`:
// because another agent asked, by splitting work out or asking another project
// for it; `parent_session_id` then says which.
export const AGENT_STARTED_BY = ['operator', 'mycroft', 'session'] as const;
export type AgentStartedBy = (typeof AGENT_STARTED_BY)[number];

// Two choices for a new session's model that are not catalogue entries: 'auto'
// has Mycroft's router choose, 'default' leaves it to Claude Code's own
// setting. Anything else is the name of a ModelOption.
// How a session started from the console treats permissions.
//   inherit — whatever Claude Code is set to on that machine
//   ask     — Claude Code's default mode: it asks before anything not already
//             allowed, and Mycroft brings each ask to the console
export const SESSION_PERMISSIONS = ['inherit', 'ask'] as const;
export type SessionPermissions = (typeof SESSION_PERMISSIONS)[number];

export const SESSION_MODEL_AUTO = 'auto';
export const SESSION_MODEL_DEFAULT = 'default';
