import { defineCapabilities } from '@hodor/core/capabilities';

// Role module capabilities. Deliberately read-only: creating or modifying
// roles (and their capability grants) is SUPERUSER-ONLY — enforced in the
// role service via actor.can('*'), never via a grantable capability, so
// role editing can never be handed out through the role form itself.
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module is
// isomorphic — client route guards import these constants too — and the
// package root pulls fastify and node built-ins into the browser bundle,
// which builds, serves, and renders a blank page (core >= 3.11.0).
export const roleCapabilities = defineCapabilities('role', {
  title: 'Roles',
  actions: {
    read: 'See roles and the declared capability catalog',
  },
});
