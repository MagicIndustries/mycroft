import { Route } from 'react-router';
import { projectRepoCapabilities as caps } from '@app/shared/projectRepo/projectRepo.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ProjectRepoList } from './ProjectRepoList.js';
import { ProjectRepoForm } from './ProjectRepoForm.js';
import { ProjectRepoView } from './ProjectRepoView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const projectRepoRoutes = [
  <Route
    key="projectRepos"
    path="/projectRepos"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectRepoList />
      </Guarded>
    }
  />,
  <Route
    key="projectRepos-new"
    path="/projectRepos/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ProjectRepoForm />
      </Guarded>
    }
  />,
  <Route
    key="projectRepos-view"
    path="/projectRepos/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectRepoView />
      </Guarded>
    }
  />,
  <Route
    key="projectRepos-edit"
    path="/projectRepos/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ProjectRepoForm />
      </Guarded>
    }
  />,
];
