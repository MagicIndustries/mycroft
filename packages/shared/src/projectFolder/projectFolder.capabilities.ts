import { defineCapabilities } from '@hodor/core/capabilities';

// ProjectFolder module capabilities — hodor sync gathers this into
// capabilities.gen.ts; the role admin form offers the group under this
// title, and gate sites import the typed keys (never string literals).
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module
// is isomorphic: client route guards import these constants, and the
// package root pulls fastify and node built-ins into the browser bundle —
// which builds, serves, and renders a blank page.
export const projectFolderCapabilities = defineCapabilities('project-folder', {
  title: 'ProjectFolders',
  actions: {
    read: 'See projectFolder records in the admin',
    create: 'Create projectFolder records',
    update: 'Edit projectFolder records',
    delete: 'Delete projectFolder records',
  },
});
