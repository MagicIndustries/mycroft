/** Cycle enforcement (ticket 05: Service→Service allowed but acyclic). */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Dependency cycles are forbidden — including service→service cycles.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-package-escape',
      severity: 'error',
      comment:
        'Cross-package imports must use the workspace name (@app/*) — relative paths must not escape their own package.',
      from: { path: '^packages/([^/]+)/' },
      to: { dependencyTypes: ['local'], path: '^packages/', pathNot: ['^packages/$1/'] },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'Imports must resolve — a dangling specifier is a broken build waiting for runtime.',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Build output is not source: a bundler's chunks import each other in circles.
    exclude: { path: '/dist/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      // dep-cruiser disables package.json "exports" resolution by default;
      // workspace packages (@app/*, @hodor/core) resolve only through it.
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'default'],
    },
  },
};
