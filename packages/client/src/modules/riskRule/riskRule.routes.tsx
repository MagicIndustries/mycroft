import { Route } from 'react-router';
import { riskRuleCapabilities as caps } from '@app/shared/riskRule/riskRule.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { RiskRuleList } from './RiskRuleList.js';
import { RiskRuleForm } from './RiskRuleForm.js';
import { RiskRuleView } from './RiskRuleView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const riskRuleRoutes = [
  <Route
    key="riskRules"
    path="/riskRules"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RiskRuleList />
      </Guarded>
    }
  />,
  <Route
    key="riskRules-new"
    path="/riskRules/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <RiskRuleForm />
      </Guarded>
    }
  />,
  <Route
    key="riskRules-view"
    path="/riskRules/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <RiskRuleView />
      </Guarded>
    }
  />,
  <Route
    key="riskRules-edit"
    path="/riskRules/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <RiskRuleForm />
      </Guarded>
    }
  />,
];
