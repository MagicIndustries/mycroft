import { Route } from 'react-router';
import { coreTurnCapabilities as caps } from '@app/shared/coreTurn/coreTurn.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { CoreTurnList } from './CoreTurnList.js';
import { CoreTurnForm } from './CoreTurnForm.js';
import { CoreTurnView } from './CoreTurnView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const coreTurnRoutes = [
  <Route
    key="coreTurns"
    path="/coreTurns"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <CoreTurnList />
      </Guarded>
    }
  />,
  <Route
    key="coreTurns-new"
    path="/coreTurns/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <CoreTurnForm />
      </Guarded>
    }
  />,
  <Route
    key="coreTurns-view"
    path="/coreTurns/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <CoreTurnView />
      </Guarded>
    }
  />,
  <Route
    key="coreTurns-edit"
    path="/coreTurns/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <CoreTurnForm />
      </Guarded>
    }
  />,
];
