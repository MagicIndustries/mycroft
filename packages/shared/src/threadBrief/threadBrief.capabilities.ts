import { defineCapabilities } from '@hodor/core/capabilities';

// ThreadBrief module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const threadBriefCapabilities = defineCapabilities('thread-brief', {
  title: 'ThreadBriefs',
  actions: {
    read: 'See threadBrief records in the admin',
    create: 'Create threadBrief records',
    update: 'Edit threadBrief records',
    delete: 'Delete threadBrief records',
  },
});
