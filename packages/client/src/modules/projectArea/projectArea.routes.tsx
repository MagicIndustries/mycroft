import { Route } from 'react-router';
import { projectAreaCapabilities as caps } from '@app/shared/projectArea/projectArea.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ProjectAreaList } from './ProjectAreaList.js';
import { ProjectAreaForm } from './ProjectAreaForm.js';
import { ProjectAreaView } from './ProjectAreaView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const projectAreaRoutes = [
  <Route
    key="projectAreas"
    path="/projectAreas"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectAreaList />
      </Guarded>
    }
  />,
  <Route
    key="projectAreas-new"
    path="/projectAreas/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ProjectAreaForm />
      </Guarded>
    }
  />,
  <Route
    key="projectAreas-view"
    path="/projectAreas/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ProjectAreaView />
      </Guarded>
    }
  />,
  <Route
    key="projectAreas-edit"
    path="/projectAreas/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ProjectAreaForm />
      </Guarded>
    }
  />,
];
