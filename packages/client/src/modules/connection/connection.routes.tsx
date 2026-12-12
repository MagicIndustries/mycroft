import { Route } from 'react-router';
import { connectionCapabilities as caps } from '@app/shared/connection/connection.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ConnectionList } from './ConnectionList.js';
import { ConnectionForm } from './ConnectionForm.js';
import { ConnectionView } from './ConnectionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const connectionRoutes = [
  <Route
    key="connections"
    path="/connections"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ConnectionList />
      </Guarded>
    }
  />,
  <Route
    key="connections-new"
    path="/connections/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ConnectionForm />
      </Guarded>
    }
  />,
  <Route
    key="connections-view"
    path="/connections/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ConnectionView />
      </Guarded>
    }
  />,
  <Route
    key="connections-edit"
    path="/connections/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ConnectionForm />
      </Guarded>
    }
  />,
];
