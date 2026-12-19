import { Route } from 'react-router';
import { accountCapabilities as caps } from '@app/shared/account/account.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { AccountList } from './AccountList.js';
import { AccountForm } from './AccountForm.js';
import { AccountView } from './AccountView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const accountRoutes = [
  <Route
    key="accounts"
    path="/accounts"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <AccountList />
      </Guarded>
    }
  />,
  <Route
    key="accounts-new"
    path="/accounts/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <AccountForm />
      </Guarded>
    }
  />,
  <Route
    key="accounts-view"
    path="/accounts/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <AccountView />
      </Guarded>
    }
  />,
  <Route
    key="accounts-edit"
    path="/accounts/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <AccountForm />
      </Guarded>
    }
  />,
];
