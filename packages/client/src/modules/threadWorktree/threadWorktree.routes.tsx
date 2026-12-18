import { Route } from 'react-router';
import { threadWorktreeCapabilities as caps } from '@app/shared/threadWorktree/threadWorktree.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadWorktreeList } from './ThreadWorktreeList.js';
import { ThreadWorktreeForm } from './ThreadWorktreeForm.js';
import { ThreadWorktreeView } from './ThreadWorktreeView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadWorktreeRoutes = [
  <Route
    key="threadWorktrees"
    path="/threadWorktrees"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadWorktreeList />
      </Guarded>
    }
  />,
  <Route
    key="threadWorktrees-new"
    path="/threadWorktrees/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadWorktreeForm />
      </Guarded>
    }
  />,
  <Route
    key="threadWorktrees-view"
    path="/threadWorktrees/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadWorktreeView />
      </Guarded>
    }
  />,
  <Route
    key="threadWorktrees-edit"
    path="/threadWorktrees/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadWorktreeForm />
      </Guarded>
    }
  />,
];
