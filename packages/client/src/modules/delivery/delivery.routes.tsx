import { Route } from 'react-router';
import { deliveryCapabilities as caps } from '@app/shared/delivery/delivery.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { DeliveryList } from './DeliveryList.js';
import { DeliveryForm } from './DeliveryForm.js';
import { DeliveryView } from './DeliveryView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const deliveryRoutes = [
  <Route
    key="deliveries"
    path="/deliveries"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeliveryList />
      </Guarded>
    }
  />,
  <Route
    key="deliveries-new"
    path="/deliveries/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <DeliveryForm />
      </Guarded>
    }
  />,
  <Route
    key="deliveries-view"
    path="/deliveries/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <DeliveryView />
      </Guarded>
    }
  />,
  <Route
    key="deliveries-edit"
    path="/deliveries/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <DeliveryForm />
      </Guarded>
    }
  />,
];
