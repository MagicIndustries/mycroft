import { Route } from 'react-router';
import { organisationCapabilities as caps } from '@app/shared/organisation/organisation.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { OrganisationList } from './OrganisationList.js';
import { OrganisationForm } from './OrganisationForm.js';
import { OrganisationView } from './OrganisationView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const organisationRoutes = [
  <Route
    key="organisations"
    path="/organisations"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OrganisationList />
      </Guarded>
    }
  />,
  <Route
    key="organisations-new"
    path="/organisations/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <OrganisationForm />
      </Guarded>
    }
  />,
  <Route
    key="organisations-view"
    path="/organisations/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OrganisationView />
      </Guarded>
    }
  />,
  <Route
    key="organisations-edit"
    path="/organisations/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <OrganisationForm />
      </Guarded>
    }
  />,
];
