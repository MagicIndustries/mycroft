import { Route } from 'react-router';
import { repoCapabilities as caps } from '@app/shared/repo/repo.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { RepoList } from './RepoList.js';
import { RepoForm } from './RepoForm.js';
import { RepoView } from './RepoView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const repoRoutes = [
  <Route
    key="repos"
    path="/repos"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RepoList />
      </Guarded>
    }
  />,
  <Route
    key="repos-new"
    path="/repos/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <RepoForm />
      </Guarded>
    }
  />,
  <Route
    key="repos-view"
    path="/repos/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RepoView />
      </Guarded>
    }
  />,
  <Route
    key="repos-edit"
    path="/repos/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <RepoForm />
      </Guarded>
    }
  />,
];
