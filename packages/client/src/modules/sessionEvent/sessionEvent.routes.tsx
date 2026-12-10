import { Route } from 'react-router';
import { sessionEventCapabilities as caps } from '@app/shared/sessionEvent/sessionEvent.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { SessionEventList } from './SessionEventList.js';
import { SessionEventView } from './SessionEventView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const sessionEventRoutes = [
  <Route
    key="sessionEvents"
    path="/sessionEvents"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionEventList />
      </Guarded>
    }
  />,
  <Route
    key="sessionEvents-view"
    path="/sessionEvents/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionEventView />
      </Guarded>
    }
  />,
];
