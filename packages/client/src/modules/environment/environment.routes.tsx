import { Route } from 'react-router';
import { environmentCapabilities as caps } from '@app/shared/environment/environment.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { EnvironmentList } from './EnvironmentList.js';
import { EnvironmentForm } from './EnvironmentForm.js';
import { EnvironmentView } from './EnvironmentView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const environmentRoutes = [
  <Route
    key="environments"
    path="/environments"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <EnvironmentList />
      </Guarded>
    }
  />,
  <Route
    key="environments-new"
    path="/environments/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <EnvironmentForm />
      </Guarded>
    }
  />,
  <Route
    key="environments-view"
    path="/environments/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <EnvironmentView />
      </Guarded>
    }
  />,
  <Route
    key="environments-edit"
    path="/environments/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <EnvironmentForm />
      </Guarded>
    }
  />,
];
