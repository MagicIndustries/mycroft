import { Route } from 'react-router';
import { modelPreferenceCapabilities as caps } from '@app/shared/modelPreference/modelPreference.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ModelPreferenceList } from './ModelPreferenceList.js';
import { ModelPreferenceForm } from './ModelPreferenceForm.js';
import { ModelPreferenceView } from './ModelPreferenceView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const modelPreferenceRoutes = [
  <Route
    key="modelPreferences"
    path="/modelPreferences"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelPreferenceList />
      </Guarded>
    }
  />,
  <Route
    key="modelPreferences-new"
    path="/modelPreferences/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ModelPreferenceForm />
      </Guarded>
    }
  />,
  <Route
    key="modelPreferences-view"
    path="/modelPreferences/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelPreferenceView />
      </Guarded>
    }
  />,
  <Route
    key="modelPreferences-edit"
    path="/modelPreferences/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ModelPreferenceForm />
      </Guarded>
    }
  />,
];
