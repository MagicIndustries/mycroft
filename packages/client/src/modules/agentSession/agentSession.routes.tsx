import { Route } from 'react-router';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { AgentSessionList } from './AgentSessionList.js';
import { AgentSessionForm } from './AgentSessionForm.js';
import { AgentSessionView } from './AgentSessionView.js';
import { SessionsBoard } from './SessionsBoard.js';
import { SessionConsole } from './SessionConsole.js';
import { SessionStart } from './SessionStart.js';
import { SessionsHandover } from './SessionsHandover.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const agentSessionRoutes = [
  // The console: what a person running sessions uses. The /agentSessions
  // screens below are the raw record admin.
  <Route
    key="sessions"
    path="/sessions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionsBoard />
      </Guarded>
    }
  />,
  <Route
    key="sessions-new"
    path="/sessions/new"
    element={
      <Guarded cap={caps.start} fallback={denied}>
        <SessionStart />
      </Guarded>
    }
  />,
  <Route
    key="sessions-handover"
    path="/sessions/handover"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionsHandover />
      </Guarded>
    }
  />,
  <Route
    key="sessions-console"
    path="/sessions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionConsole />
      </Guarded>
    }
  />,
  <Route
    key="agentSessions"
    path="/agentSessions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <AgentSessionList />
      </Guarded>
    }
  />,
  <Route
    key="agentSessions-new"
    path="/agentSessions/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <AgentSessionForm />
      </Guarded>
    }
  />,
  <Route
    key="agentSessions-view"
    path="/agentSessions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <AgentSessionView />
      </Guarded>
    }
  />,
  <Route
    key="agentSessions-edit"
    path="/agentSessions/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <AgentSessionForm />
      </Guarded>
    }
  />,
];
