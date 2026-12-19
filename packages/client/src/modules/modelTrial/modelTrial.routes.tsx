import { Route } from 'react-router';
import { modelTrialCapabilities as caps } from '@app/shared/modelTrial/modelTrial.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ModelTrialList } from './ModelTrialList.js';
import { TrialComparison } from './TrialComparison.js';
import { ModelTrialForm } from './ModelTrialForm.js';
import { ModelTrialView } from './ModelTrialView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const modelTrialRoutes = [
  <Route
    key="modelTrials"
    path="/modelTrials"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <TrialComparison />
      </Guarded>
    }
  />,
  <Route
    key="modelTrials-records"
    path="/modelTrials/records"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelTrialList />
      </Guarded>
    }
  />,
  <Route
    key="modelTrials-new"
    path="/modelTrials/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ModelTrialForm />
      </Guarded>
    }
  />,
  <Route
    key="modelTrials-view"
    path="/modelTrials/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelTrialView />
      </Guarded>
    }
  />,
  <Route
    key="modelTrials-edit"
    path="/modelTrials/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ModelTrialForm />
      </Guarded>
    }
  />,
];
