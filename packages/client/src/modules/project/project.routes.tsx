import { Route } from 'react-router';
import { projectCapabilities as caps } from '@app/shared/project/project.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ProjectList } from './ProjectList.js';
import { ProjectForm } from './ProjectForm.js';
import { ProjectView } from './ProjectView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const projectRoutes = [
  <Route
    key="projects"
    path="/projects"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectList />
      </Guarded>
    }
  />,
  <Route
    key="projects-new"
    path="/projects/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ProjectForm />
      </Guarded>
    }
  />,
  <Route
    key="projects-view"
    path="/projects/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectView />
      </Guarded>
    }
  />,
  <Route
    key="projects-edit"
    path="/projects/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ProjectForm />
      </Guarded>
    }
  />,
];
