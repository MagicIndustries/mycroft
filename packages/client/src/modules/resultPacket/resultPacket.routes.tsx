import { Route } from 'react-router';
import { resultPacketCapabilities as caps } from '@app/shared/resultPacket/resultPacket.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { ResultPacketList } from './ResultPacketList.js';
import { ResultPacketForm } from './ResultPacketForm.js';
import { ResultPacketView } from './ResultPacketView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const resultPacketRoutes = [
  <Route
    key="resultPackets"
    path="/resultPackets"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ResultPacketList />
      </Guarded>
    }
  />,
  <Route
    key="resultPackets-new"
    path="/resultPackets/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <ResultPacketForm />
      </Guarded>
    }
  />,
  <Route
    key="resultPackets-view"
    path="/resultPackets/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <ResultPacketView />
      </Guarded>
    }
  />,
  <Route
    key="resultPackets-edit"
    path="/resultPackets/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <ResultPacketForm />
      </Guarded>
    }
  />,
];
