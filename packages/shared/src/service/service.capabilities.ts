import { defineCapabilities } from '@hodor/core/capabilities';

// Service module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const serviceCapabilities = defineCapabilities('service', {
  title: 'Services',
  actions: {
    read: 'See service records in the admin',
    create: 'Create service records',
    update: 'Edit service records',
    delete: 'Delete service records',
  },
});
