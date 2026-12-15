import { Route } from 'react-router';
import { threadCapabilities as caps } from '@app/shared/thread/thread.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadConsole } from './ThreadConsole.js';
import { ThreadTree } from './ThreadTree.js';
import { ThreadList } from './ThreadList.js';
import { ThreadForm } from './ThreadForm.js';
import { ThreadView } from './ThreadView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadRoutes = [
  // The console: the full-screen place the operator works from. App.tsx
  // renders it outside the admin shell. The /threads screens below are the
  // raw record admin.
  <Route
    key="console"
    path="/console"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadConsole />
      </Guarded>
    }
  />,
  // Every thread with what split out of it and what is working for it.
  <Route
    key="console-tree"
    path="/console/tree"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadTree />
      </Guarded>
    }
  />,
  <Route
    key="threads"
    path="/threads"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadList />
      </Guarded>
    }
  />,
  <Route
    key="threads-new"
    path="/threads/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadForm />
      </Guarded>
    }
  />,
  <Route
    key="threads-view"
    path="/threads/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadView />
      </Guarded>
    }
  />,
  <Route
    key="threads-edit"
    path="/threads/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadForm />
      </Guarded>
    }
  />,
];
