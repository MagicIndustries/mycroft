import { Route } from 'react-router';
import { workRequestCapabilities as caps } from '@app/shared/workRequest/workRequest.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { WorkRequestList } from './WorkRequestList.js';
import { WorkRequestAsk } from './WorkRequestAsk.js';
import { WorkRequestForm } from './WorkRequestForm.js';
import { WorkRequestView } from './WorkRequestView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const workRequestRoutes = [
  <Route
    key="workRequests"
    path="/workRequests"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkRequestList />
      </Guarded>
    }
  />,
  <Route
    key="workRequests-new"
    path="/workRequests/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <WorkRequestAsk />
      </Guarded>
    }
  />,
  <Route
    key="workRequests-view"
    path="/workRequests/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkRequestView />
      </Guarded>
    }
  />,
  <Route
    key="workRequests-edit"
    path="/workRequests/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <WorkRequestForm />
      </Guarded>
    }
  />,
];
