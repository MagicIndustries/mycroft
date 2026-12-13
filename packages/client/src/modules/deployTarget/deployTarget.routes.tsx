import { Route } from 'react-router';
import { deployTargetCapabilities as caps } from '@app/shared/deployTarget/deployTarget.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { DeployTargetList } from './DeployTargetList.js';
import { DeployTargetForm } from './DeployTargetForm.js';
import { DeployTargetView } from './DeployTargetView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const deployTargetRoutes = [
  <Route
    key="deployTargets"
    path="/deployTargets"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeployTargetList />
      </Guarded>
    }
  />,
  <Route
    key="deployTargets-new"
    path="/deployTargets/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <DeployTargetForm />
      </Guarded>
    }
  />,
  <Route
    key="deployTargets-view"
    path="/deployTargets/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeployTargetView />
      </Guarded>
    }
  />,
  <Route
    key="deployTargets-edit"
    path="/deployTargets/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <DeployTargetForm />
      </Guarded>
    }
  />,
];
