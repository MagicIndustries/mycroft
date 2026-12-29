import { Route } from 'react-router';
import { briefAmendmentCapabilities as caps } from '@app/shared/briefAmendment/briefAmendment.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { BriefAmendmentList } from './BriefAmendmentList.js';
import { BriefAmendmentForm } from './BriefAmendmentForm.js';
import { BriefAmendmentView } from './BriefAmendmentView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const briefAmendmentRoutes = [
  <Route
    key="briefAmendments"
    path="/briefAmendments"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <BriefAmendmentList />
      </Guarded>
    }
  />,
  <Route
    key="briefAmendments-new"
    path="/briefAmendments/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <BriefAmendmentForm />
      </Guarded>
    }
  />,
  <Route
    key="briefAmendments-view"
    path="/briefAmendments/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <BriefAmendmentView />
      </Guarded>
    }
  />,
  <Route
    key="briefAmendments-edit"
    path="/briefAmendments/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <BriefAmendmentForm />
      </Guarded>
    }
  />,
];
