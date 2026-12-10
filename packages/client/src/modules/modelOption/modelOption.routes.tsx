import { Route } from 'react-router';
import { modelOptionCapabilities as caps } from '@app/shared/modelOption/modelOption.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ModelOptionList } from './ModelOptionList.js';
import { ModelOptionForm } from './ModelOptionForm.js';
import { ModelOptionView } from './ModelOptionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const modelOptionRoutes = [
  <Route
    key="modelOptions"
    path="/modelOptions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelOptionList />
      </Guarded>
    }
  />,
  <Route
    key="modelOptions-new"
    path="/modelOptions/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ModelOptionForm />
      </Guarded>
    }
  />,
  <Route
    key="modelOptions-view"
    path="/modelOptions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ModelOptionView />
      </Guarded>
    }
  />,
  <Route
    key="modelOptions-edit"
    path="/modelOptions/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ModelOptionForm />
      </Guarded>
    }
  />,
];
