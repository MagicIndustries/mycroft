import { Route } from 'react-router';
import { parkedItemCapabilities as caps } from '@app/shared/parkedItem/parkedItem.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ParkedItemList } from './ParkedItemList.js';
import { ParkedItemForm } from './ParkedItemForm.js';
import { ParkedItemView } from './ParkedItemView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const parkedItemRoutes = [
  <Route
    key="parkedItems"
    path="/parkedItems"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ParkedItemList />
      </Guarded>
    }
  />,
  <Route
    key="parkedItems-new"
    path="/parkedItems/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ParkedItemForm />
      </Guarded>
    }
  />,
  <Route
    key="parkedItems-view"
    path="/parkedItems/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ParkedItemView />
      </Guarded>
    }
  />,
  <Route
    key="parkedItems-edit"
    path="/parkedItems/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ParkedItemForm />
      </Guarded>
    }
  />,
];
