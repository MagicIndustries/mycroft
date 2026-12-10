import { Route } from 'react-router';
import { routeDecisionCapabilities as caps } from '@app/shared/routeDecision/routeDecision.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { RouteDecisionList } from './RouteDecisionList.js';
import { RouteDecisionView } from './RouteDecisionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const routeDecisionRoutes = [
  <Route
    key="routeDecisions"
    path="/routeDecisions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RouteDecisionList />
      </Guarded>
    }
  />,
  <Route
    key="routeDecisions-view"
    path="/routeDecisions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RouteDecisionView />
      </Guarded>
    }
  />,
];
