import { Route } from 'react-router';
import { threadProjectCapabilities as caps } from '@app/shared/threadProject/threadProject.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadProjectList } from './ThreadProjectList.js';
import { ThreadProjectForm } from './ThreadProjectForm.js';
import { ThreadProjectView } from './ThreadProjectView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadProjectRoutes = [
  <Route
    key="threadProjects"
    path="/threadProjects"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadProjectList />
      </Guarded>
    }
  />,
  <Route
    key="threadProjects-new"
    path="/threadProjects/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadProjectForm />
      </Guarded>
    }
  />,
  <Route
    key="threadProjects-view"
    path="/threadProjects/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadProjectView />
      </Guarded>
    }
  />,
  <Route
    key="threadProjects-edit"
    path="/threadProjects/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadProjectForm />
      </Guarded>
    }
  />,
];
