import { Route } from 'react-router';
import { busMessageCapabilities as caps } from '@app/shared/busMessage/busMessage.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { BusMessageList } from './BusMessageList.js';
import { BusMessageForm } from './BusMessageForm.js';
import { BusMessageView } from './BusMessageView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const busMessageRoutes = [
  <Route
    key="busMessages"
    path="/busMessages"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <BusMessageList />
      </Guarded>
    }
  />,
  <Route
    key="busMessages-new"
    path="/busMessages/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <BusMessageForm />
      </Guarded>
    }
  />,
  <Route
    key="busMessages-view"
    path="/busMessages/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <BusMessageView />
      </Guarded>
    }
  />,
  <Route
    key="busMessages-edit"
    path="/busMessages/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <BusMessageForm />
      </Guarded>
    }
  />,
];
