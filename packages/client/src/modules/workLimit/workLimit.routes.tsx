import { Route } from 'react-router';
import { workLimitCapabilities as caps } from '@app/shared/workLimit/workLimit.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { WorkLimitList } from './WorkLimitList.js';
import { WorkLimitForm } from './WorkLimitForm.js';
import { WorkLimitView } from './WorkLimitView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const workLimitRoutes = [
  <Route
    key="workLimits"
    path="/workLimits"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkLimitList />
      </Guarded>
    }
  />,
  <Route
    key="workLimits-new"
    path="/workLimits/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <WorkLimitForm />
      </Guarded>
    }
  />,
  <Route
    key="workLimits-view"
    path="/workLimits/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkLimitView />
      </Guarded>
    }
  />,
  <Route
    key="workLimits-edit"
    path="/workLimits/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <WorkLimitForm />
      </Guarded>
    }
  />,
];
