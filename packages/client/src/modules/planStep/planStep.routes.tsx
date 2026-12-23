import { Route } from 'react-router';
import { planStepCapabilities as caps } from '@app/shared/planStep/planStep.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { PlanStepList } from './PlanStepList.js';
import { PlanStepForm } from './PlanStepForm.js';
import { PlanStepView } from './PlanStepView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const planStepRoutes = [
  <Route
    key="planSteps"
    path="/planSteps"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PlanStepList />
      </Guarded>
    }
  />,
  <Route
    key="planSteps-new"
    path="/planSteps/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <PlanStepForm />
      </Guarded>
    }
  />,
  <Route
    key="planSteps-view"
    path="/planSteps/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PlanStepView />
      </Guarded>
    }
  />,
  <Route
    key="planSteps-edit"
    path="/planSteps/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <PlanStepForm />
      </Guarded>
    }
  />,
];
