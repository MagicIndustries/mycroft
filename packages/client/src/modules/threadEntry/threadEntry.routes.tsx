import { Route } from 'react-router';
import { threadEntryCapabilities as caps } from '@app/shared/threadEntry/threadEntry.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ThreadEntryList } from './ThreadEntryList.js';
import { ThreadEntryForm } from './ThreadEntryForm.js';
import { ThreadEntryView } from './ThreadEntryView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const threadEntryRoutes = [
  <Route
    key="threadEntries"
    path="/threadEntries"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadEntryList />
      </Guarded>
    }
  />,
  <Route
    key="threadEntries-new"
    path="/threadEntries/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ThreadEntryForm />
      </Guarded>
    }
  />,
  <Route
    key="threadEntries-view"
    path="/threadEntries/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ThreadEntryView />
      </Guarded>
    }
  />,
  <Route
    key="threadEntries-edit"
    path="/threadEntries/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ThreadEntryForm />
      </Guarded>
    }
  />,
];
