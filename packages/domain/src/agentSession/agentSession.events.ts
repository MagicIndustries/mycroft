// AgentSession module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface AgentSessionEvents {
  'agentSession.created': { id: number; actor?: number };
  'agentSession.changed': { id: number };
  'agentSession.removed': { id: number; actor?: number };
}
