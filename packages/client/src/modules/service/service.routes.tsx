import { Route } from 'react-router';
import { serviceCapabilities as caps } from '@app/shared/service/service.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ServiceList } from './ServiceList.js';
import { ServiceForm } from './ServiceForm.js';
import { ServiceView } from './ServiceView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const serviceRoutes = [
  <Route
    key="services"
    path="/services"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ServiceList />
      </Guarded>
    }
  />,
  <Route
    key="services-new"
    path="/services/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ServiceForm />
      </Guarded>
    }
  />,
  <Route
    key="services-view"
    path="/services/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ServiceView />
      </Guarded>
    }
  />,
  <Route
    key="services-edit"
    path="/services/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ServiceForm />
      </Guarded>
    }
  />,
];
