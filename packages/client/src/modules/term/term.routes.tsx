import { Route } from 'react-router';
import { termCapabilities as caps } from '@app/shared/term/term.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { TermList } from './TermList.js';
import { TermForm } from './TermForm.js';
import { TermView } from './TermView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const termRoutes = [
  <Route
    key="terms"
    path="/terms"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <TermList />
      </Guarded>
    }
  />,
  <Route
    key="terms-new"
    path="/terms/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <TermForm />
      </Guarded>
    }
  />,
  <Route
    key="terms-view"
    path="/terms/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <TermView />
      </Guarded>
    }
  />,
  <Route
    key="terms-edit"
    path="/terms/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <TermForm />
      </Guarded>
    }
  />,
];
