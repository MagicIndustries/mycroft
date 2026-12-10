import { Route } from 'react-router';
import { projectFolderCapabilities as caps } from '@app/shared/projectFolder/projectFolder.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ProjectFolderList } from './ProjectFolderList.js';
import { ProjectFolderForm } from './ProjectFolderForm.js';
import { ProjectFolderView } from './ProjectFolderView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const projectFolderRoutes = [
  <Route
    key="projectFolders"
    path="/projectFolders"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectFolderList />
      </Guarded>
    }
  />,
  <Route
    key="projectFolders-new"
    path="/projectFolders/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ProjectFolderForm />
      </Guarded>
    }
  />,
  <Route
    key="projectFolders-view"
    path="/projectFolders/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectFolderView />
      </Guarded>
    }
  />,
  <Route
    key="projectFolders-edit"
    path="/projectFolders/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ProjectFolderForm />
      </Guarded>
    }
  />,
];
