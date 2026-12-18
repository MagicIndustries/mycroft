import { Route } from 'react-router';
import { mergeConflictCapabilities as caps } from '@app/shared/mergeConflict/mergeConflict.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { MergeConflictList } from './MergeConflictList.js';
import { MergeConflictForm } from './MergeConflictForm.js';
import { MergeConflictView } from './MergeConflictView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const mergeConflictRoutes = [
  <Route
    key="mergeConflicts"
    path="/mergeConflicts"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <MergeConflictList />
      </Guarded>
    }
  />,
  <Route
    key="mergeConflicts-new"
    path="/mergeConflicts/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <MergeConflictForm />
      </Guarded>
    }
  />,
  <Route
    key="mergeConflicts-view"
    path="/mergeConflicts/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <MergeConflictView />
      </Guarded>
    }
  />,
  <Route
    key="mergeConflicts-edit"
    path="/mergeConflicts/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <MergeConflictForm />
      </Guarded>
    }
  />,
];
