import { Route } from 'react-router';
import { partProposalCapabilities as caps } from '@app/shared/partProposal/partProposal.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { PartProposalList } from './PartProposalList.js';
import { PartProposalView } from './PartProposalView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const partProposalRoutes = [
  <Route
    key="partProposals"
    path="/partProposals"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PartProposalList />
      </Guarded>
    }
  />,
  <Route
    key="partProposals-view"
    path="/partProposals/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <PartProposalView />
      </Guarded>
    }
  />,
];
