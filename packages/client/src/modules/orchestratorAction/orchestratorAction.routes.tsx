import { Route } from 'react-router';
import { orchestratorActionCapabilities as caps } from '@app/shared/orchestratorAction/orchestratorAction.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { OrchestratorActionList } from './OrchestratorActionList.js';
import { OrchestratorActionForm } from './OrchestratorActionForm.js';
import { OrchestratorActionView } from './OrchestratorActionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const orchestratorActionRoutes = [
  <Route
    key="orchestratorActions"
    path="/orchestratorActions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OrchestratorActionList />
      </Guarded>
    }
  />,
  <Route
    key="orchestratorActions-new"
    path="/orchestratorActions/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <OrchestratorActionForm />
      </Guarded>
    }
  />,
  <Route
    key="orchestratorActions-view"
    path="/orchestratorActions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OrchestratorActionView />
      </Guarded>
    }
  />,
  <Route
    key="orchestratorActions-edit"
    path="/orchestratorActions/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <OrchestratorActionForm />
      </Guarded>
    }
  />,
];
