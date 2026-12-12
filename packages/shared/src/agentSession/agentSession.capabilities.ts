import { defineCapabilities } from '@hodor/core/capabilities';

// AgentSession module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const agentSessionCapabilities = defineCapabilities('agent-session', {
  title: 'AgentSessions',
  actions: {
    read: 'See agentSession records in the admin',
    create: 'Create agentSession records',
    update: 'Edit agentSession records',
    delete: 'Delete agentSession records',
    message: 'Send a message to a running session',
    start: 'Start a new session in a project',
    end: 'End a session or take an ended one off the board',
    park: 'Park a note on a session to come back to',
    approve: 'Allow or deny what a session asks permission to do',
  },
});
