// What the server pushes to open control surfaces about sessions. hodor sync
// merges this into SocketEvents; packages/server/src/sockets.ts decides who
// receives it.
export interface AgentSessionSocketEvents {
  /** Something about this session changed — state, a new event, a message. Refetch it. */
  'agentSession.changed': { id: number };
}
