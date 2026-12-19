import { Route } from 'react-router';
import { quotaReadingCapabilities as caps } from '@app/shared/quotaReading/quotaReading.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { QuotaReadingList } from './QuotaReadingList.js';
import { QuotaReadingForm } from './QuotaReadingForm.js';
import { QuotaReadingView } from './QuotaReadingView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const quotaReadingRoutes = [
  <Route
    key="quotaReadings"
    path="/quotaReadings"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <QuotaReadingList />
      </Guarded>
    }
  />,
  <Route
    key="quotaReadings-new"
    path="/quotaReadings/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <QuotaReadingForm />
      </Guarded>
    }
  />,
  <Route
    key="quotaReadings-view"
    path="/quotaReadings/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <QuotaReadingView />
      </Guarded>
    }
  />,
  <Route
    key="quotaReadings-edit"
    path="/quotaReadings/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <QuotaReadingForm />
      </Guarded>
    }
  />,
];
