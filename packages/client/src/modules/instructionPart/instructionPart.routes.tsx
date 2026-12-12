import { Route } from 'react-router';
import { instructionPartCapabilities as caps } from '@app/shared/instructionPart/instructionPart.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { InstructionPartList } from './InstructionPartList.js';
import { InstructionPartForm } from './InstructionPartForm.js';
import { InstructionPartView } from './InstructionPartView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const instructionPartRoutes = [
  <Route
    key="instructionParts"
    path="/instructionParts"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <InstructionPartList />
      </Guarded>
    }
  />,
  <Route
    key="instructionParts-new"
    path="/instructionParts/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <InstructionPartForm />
      </Guarded>
    }
  />,
  <Route
    key="instructionParts-view"
    path="/instructionParts/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <InstructionPartView />
      </Guarded>
    }
  />,
  <Route
    key="instructionParts-edit"
    path="/instructionParts/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <InstructionPartForm />
      </Guarded>
    }
  />,
];
