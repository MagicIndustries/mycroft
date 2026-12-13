import { Route } from 'react-router';
import { deploymentCapabilities as caps } from '@app/shared/deployment/deployment.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { DeploymentList } from './DeploymentList.js';
import { DeploymentView } from './DeploymentView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const deploymentRoutes = [
  <Route
    key="deployments"
    path="/deployments"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeploymentList />
      </Guarded>
    }
  />,
  <Route
    key="deployments-view"
    path="/deployments/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeploymentView />
      </Guarded>
    }
  />,
];
