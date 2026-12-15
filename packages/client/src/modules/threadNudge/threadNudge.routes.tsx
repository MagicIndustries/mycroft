import { Route } from 'react-router';
import { threadNudgeCapabilities as caps } from '@app/shared/threadNudge/threadNudge.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadNudgeList } from './ThreadNudgeList.js';
import { ThreadNudgeForm } from './ThreadNudgeForm.js';
import { ThreadNudgeView } from './ThreadNudgeView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadNudgeRoutes = [
  <Route
    key="threadNudges"
    path="/threadNudges"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadNudgeList />
      </Guarded>
    }
  />,
  <Route
    key="threadNudges-new"
    path="/threadNudges/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadNudgeForm />
      </Guarded>
    }
  />,
  <Route
    key="threadNudges-view"
    path="/threadNudges/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadNudgeView />
      </Guarded>
    }
  />,
  <Route
    key="threadNudges-edit"
    path="/threadNudges/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadNudgeForm />
      </Guarded>
    }
  />,
];
