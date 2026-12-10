import { defineCapabilities } from '@hodor/core/capabilities';

// User module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module is
// isomorphic — client route guards import these constants too — and the
// package root pulls fastify and node built-ins into the browser bundle,
// which builds, serves, and renders a blank page (core >= 3.11.0).
export const userCapabilities = defineCapabilities('user', {
  title: 'Users',
  actions: {
    read: 'See user accounts in the admin',
    create: 'Create user accounts',
    update: 'Edit user accounts (not their role)',
    delete: 'Delete user accounts',
    'assign-role':
      "Change which role a user holds (never edit roles; capped at the assigner's own capabilities)",
  },
});
