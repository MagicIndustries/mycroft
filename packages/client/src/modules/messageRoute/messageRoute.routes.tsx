import { Route } from 'react-router';
import { messageRouteCapabilities as caps } from '@app/shared/messageRoute/messageRoute.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { MessageRouteList } from './MessageRouteList.js';
import { MessageRouteForm } from './MessageRouteForm.js';
import { MessageRouteView } from './MessageRouteView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const messageRouteRoutes = [
  <Route
    key="messageRoutes"
    path="/messageRoutes"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <MessageRouteList />
      </Guarded>
    }
  />,
  <Route
    key="messageRoutes-new"
    path="/messageRoutes/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <MessageRouteForm />
      </Guarded>
    }
  />,
  <Route
    key="messageRoutes-view"
    path="/messageRoutes/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <MessageRouteView />
      </Guarded>
    }
  />,
  <Route
    key="messageRoutes-edit"
    path="/messageRoutes/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <MessageRouteForm />
      </Guarded>
    }
  />,
];
