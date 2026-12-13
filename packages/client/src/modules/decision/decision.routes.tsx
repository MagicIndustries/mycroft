import { Route } from 'react-router';
import { decisionCapabilities as caps } from '@app/shared/decision/decision.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { DecisionList } from './DecisionList.js';
import { DecisionForm } from './DecisionForm.js';
import { DecisionView } from './DecisionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const decisionRoutes = [
  <Route
    key="decisions"
    path="/decisions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DecisionList />
      </Guarded>
    }
  />,
  <Route
    key="decisions-new"
    path="/decisions/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <DecisionForm />
      </Guarded>
    }
  />,
  <Route
    key="decisions-view"
    path="/decisions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DecisionView />
      </Guarded>
    }
  />,
  <Route
    key="decisions-edit"
    path="/decisions/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <DecisionForm />
      </Guarded>
    }
  />,
];
