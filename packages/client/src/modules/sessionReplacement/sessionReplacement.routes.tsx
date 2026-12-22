import { Route } from 'react-router';
import { sessionReplacementCapabilities as caps } from '@app/shared/sessionReplacement/sessionReplacement.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { SessionReplacementList } from './SessionReplacementList.js';
import { SessionReplacementForm } from './SessionReplacementForm.js';
import { SessionReplacementView } from './SessionReplacementView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const sessionReplacementRoutes = [
  <Route
    key="sessionReplacements"
    path="/sessionReplacements"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionReplacementList />
      </Guarded>
    }
  />,
  <Route
    key="sessionReplacements-new"
    path="/sessionReplacements/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <SessionReplacementForm />
      </Guarded>
    }
  />,
  <Route
    key="sessionReplacements-view"
    path="/sessionReplacements/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <SessionReplacementView />
      </Guarded>
    }
  />,
  <Route
    key="sessionReplacements-edit"
    path="/sessionReplacements/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <SessionReplacementForm />
      </Guarded>
    }
  />,
];
