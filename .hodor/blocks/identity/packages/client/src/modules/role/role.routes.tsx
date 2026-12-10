import { Route } from 'react-router';
import { Guarded } from '../auth/Guarded.js';
import { Roles } from './Roles.js';
import { RoleForm } from './RoleForm.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx. The role
// screens are gated client-side on role:read (UX; the API enforces).

export const roleRoutes = [
  <Route
    key="roles"
    path="/roles"
    element={
      <Guarded cap="role:read" fallback={<p>Not authorized.</p>}>
        <Roles />
      </Guarded>
    }
  />,
  <Route
    key="role-new"
    path="/roles/new"
    element={
      <Guarded cap="role:read" fallback={<p>Not authorized.</p>}>
        <RoleForm />
      </Guarded>
    }
  />,
  <Route
    key="role-edit"
    path="/roles/:id"
    element={
      <Guarded cap="role:read" fallback={<p>Not authorized.</p>}>
        <RoleForm />
      </Guarded>
    }
  />,
];
