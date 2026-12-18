import { Route } from 'react-router';
import { repoNeedCapabilities as caps } from '@app/shared/repoNeed/repoNeed.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { RepoNeedList } from './RepoNeedList.js';
import { RepoNeedForm } from './RepoNeedForm.js';
import { RepoNeedView } from './RepoNeedView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const repoNeedRoutes = [
  <Route
    key="repoNeeds"
    path="/repoNeeds"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RepoNeedList />
      </Guarded>
    }
  />,
  <Route
    key="repoNeeds-new"
    path="/repoNeeds/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <RepoNeedForm />
      </Guarded>
    }
  />,
  <Route
    key="repoNeeds-view"
    path="/repoNeeds/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RepoNeedView />
      </Guarded>
    }
  />,
  <Route
    key="repoNeeds-edit"
    path="/repoNeeds/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <RepoNeedForm />
      </Guarded>
    }
  />,
];
