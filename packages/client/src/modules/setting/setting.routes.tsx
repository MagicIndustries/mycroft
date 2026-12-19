import { Route } from 'react-router';
import { NodeSettings } from './NodeSettings.js';
import { OperatorSettings } from './OperatorSettings.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx. A person's own
// settings need no capability: anyone signed in may change theirs, and the
// shell this renders inside already requires a sign-in.
// hodor-guard: none — a person's own settings; the server lets any signed-in
// caller read and write theirs, and only app-wide defaults need a capability.

export const settingRoutes = [
  <Route
    key="settings"
    path="/settings"
    element={
      <div className="space-y-10">
        <OperatorSettings />
        <NodeSettings />
      </div>
    }
  />,
];
