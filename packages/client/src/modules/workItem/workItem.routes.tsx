import { Route } from 'react-router';
import { workItemCapabilities as caps } from '@app/shared/workItem/workItem.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { WorkItemList } from './WorkItemList.js';
import { WorkItemForm } from './WorkItemForm.js';
import { WorkItemView } from './WorkItemView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const workItemRoutes = [
  <Route
    key="workItems"
    path="/workItems"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkItemList />
      </Guarded>
    }
  />,
  <Route
    key="workItems-new"
    path="/workItems/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <WorkItemForm />
      </Guarded>
    }
  />,
  <Route
    key="workItems-view"
    path="/workItems/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <WorkItemView />
      </Guarded>
    }
  />,
  <Route
    key="workItems-edit"
    path="/workItems/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <WorkItemForm />
      </Guarded>
    }
  />,
];
