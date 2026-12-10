import { defineCapabilities } from '@hodor/core/capabilities';

// Settings module capabilities — hodor sync gathers this into
// capabilities.gen.ts; gate sites import the typed keys.
//
// The import is '@hodor/core/capabilities', not '@hodor/core'. This module is
// isomorphic — client route guards import these constants too — and the
// package root pulls fastify and node built-ins into the browser bundle,
// which builds, serves, and renders a blank page (core >= 3.11.0).
export const settingCapabilities = defineCapabilities('setting', {
  title: 'Settings',
  actions: {
    admin: 'Read and change site settings',
  },
});
