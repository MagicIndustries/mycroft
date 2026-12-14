import { defineCapabilities } from '@hodor/core/capabilities';

// ThreadEntry module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const threadEntryCapabilities = defineCapabilities('thread-entry', {
  title: 'ThreadEntries',
  actions: {
    read: 'See threadEntry records in the admin',
    create: 'Create threadEntry records',
    update: 'Edit threadEntry records',
    delete: 'Delete threadEntry records',
  },
});
