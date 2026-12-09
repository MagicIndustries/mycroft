import { defineConfig, defaultExclude } from 'vitest/config';

export default defineConfig({
  test: {
    // .hodor/blocks holds install-time base snapshots for 'hodor update' —
    // bookkeeping, not app code. Never run (or count) tests from there.
    exclude: [...defaultExclude, '**/.hodor/**'],
    passWithNoTests: true,
  },
});
