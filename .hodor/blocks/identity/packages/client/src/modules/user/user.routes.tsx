import { Route } from 'react-router';
import { Guarded } from '../auth/Guarded.js';
import { Users } from './Users.js';
import { UserForm } from './UserForm.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx. The user
// screens are gated client-side on the user capabilities (UX; the API
// enforces), matching role.routes.tsx beside this file.

const denied = <p>Not authorized.</p>;

export const userRoutes = [
  <Route
    key="users"
    path="/users"
    element={
      <Guarded cap="user:read" fallback={denied}>
        <Users />
      </Guarded>
    }
  />,
  <Route
    key="user-new"
    path="/users/new"
    element={
      <Guarded cap="user:create" fallback={denied}>
        <UserForm />
      </Guarded>
    }
  />,
  <Route
    key="user-edit"
    path="/users/:id"
    element={
      <Guarded cap="user:update" fallback={denied}>
        <UserForm />
      </Guarded>
    }
  />,
];
