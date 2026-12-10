// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the agentSession table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const AGENT_SESSION_KIND = ['claude_code'] as const;
export type AgentSessionKind = (typeof AGENT_SESSION_KIND)[number];

export const AGENT_SESSION_LAUNCH = ['background', 'interactive', 'unknown'] as const;
export type AgentSessionLaunch = (typeof AGENT_SESSION_LAUNCH)[number];

export const AGENT_SESSION_STATE = ['working', 'idle', 'held', 'ended'] as const;
export type AgentSessionState = (typeof AGENT_SESSION_STATE)[number];
