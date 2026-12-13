import { defineCapabilities } from '@hodor/core/capabilities';

// DeployTarget module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const deployTargetCapabilities = defineCapabilities('deploy-target', {
  title: 'DeployTargets',
  actions: {
    read: 'See deployTarget records in the admin',
    create: 'Create deployTarget records',
    update: 'Edit deployTarget records',
    delete: 'Delete deployTarget records',
  },
});
