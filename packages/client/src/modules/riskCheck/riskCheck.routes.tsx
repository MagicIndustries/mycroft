import { Route } from 'react-router';
import { riskCheckCapabilities as caps } from '@app/shared/riskCheck/riskCheck.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { RiskCheckList } from './RiskCheckList.js';
import { RiskCheckForm } from './RiskCheckForm.js';
import { RiskCheckView } from './RiskCheckView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const riskCheckRoutes = [
  <Route
    key="riskChecks"
    path="/riskChecks"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RiskCheckList />
      </Guarded>
    }
  />,
  <Route
    key="riskChecks-new"
    path="/riskChecks/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <RiskCheckForm />
      </Guarded>
    }
  />,
  <Route
    key="riskChecks-view"
    path="/riskChecks/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RiskCheckView />
      </Guarded>
    }
  />,
  <Route
    key="riskChecks-edit"
    path="/riskChecks/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <RiskCheckForm />
      </Guarded>
    }
  />,
];
