import { Route } from 'react-router';
import { secretCapabilities as caps } from '@app/shared/secret/secret.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { SecretList } from './SecretList.js';
import { SecretForm } from './SecretForm.js';
import { SecretView } from './SecretView.js';
import { SecretRotateScreen } from './SecretRotate.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const secretRoutes = [
  <Route
    key="secrets"
    path="/secrets"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SecretList />
      </Guarded>
    }
  />,
  <Route
    key="secrets-new"
    path="/secrets/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <SecretForm />
      </Guarded>
    }
  />,
  <Route
    key="secrets-view"
    path="/secrets/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SecretView />
      </Guarded>
    }
  />,
  <Route
    key="secrets-edit"
    path="/secrets/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <SecretForm />
      </Guarded>
    }
  />,
  <Route
    key="secrets-rotate"
    path="/secrets/:id/rotate"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <SecretRotateScreen />
      </Guarded>
    }
  />,
];
