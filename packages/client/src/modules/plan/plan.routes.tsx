import { Route } from 'react-router';
import { planCapabilities as caps } from '@app/shared/plan/plan.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { PlanList } from './PlanList.js';
import { PlanForm } from './PlanForm.js';
import { PlanView } from './PlanView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const planRoutes = [
  <Route
    key="plans"
    path="/plans"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PlanList />
      </Guarded>
    }
  />,
  <Route
    key="plans-new"
    path="/plans/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <PlanForm />
      </Guarded>
    }
  />,
  <Route
    key="plans-view"
    path="/plans/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PlanView />
      </Guarded>
    }
  />,
  <Route
    key="plans-edit"
    path="/plans/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <PlanForm />
      </Guarded>
    }
  />,
];
