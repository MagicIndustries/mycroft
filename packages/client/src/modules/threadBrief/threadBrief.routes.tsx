import { Route } from 'react-router';
import { threadBriefCapabilities as caps } from '@app/shared/threadBrief/threadBrief.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadBriefList } from './ThreadBriefList.js';
import { ThreadBriefForm } from './ThreadBriefForm.js';
import { ThreadBriefView } from './ThreadBriefView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadBriefRoutes = [
  <Route
    key="threadBriefs"
    path="/threadBriefs"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadBriefList />
      </Guarded>
    }
  />,
  <Route
    key="threadBriefs-new"
    path="/threadBriefs/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadBriefForm />
      </Guarded>
    }
  />,
  <Route
    key="threadBriefs-view"
    path="/threadBriefs/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadBriefView />
      </Guarded>
    }
  />,
  <Route
    key="threadBriefs-edit"
    path="/threadBriefs/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadBriefForm />
      </Guarded>
    }
  />,
];
