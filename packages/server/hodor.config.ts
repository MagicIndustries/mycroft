import { env, loadConfig } from '@hodor/core';

// One typed config per server package (spec §3.2). Secrets and environment
// deltas come from .env; everything else is declared here and validated at boot.
export const config = loadConfig({
  server: {
    name: 'mycroft',
    // `env.*` throughout, rather than reading process.env by hand. The
    // readers collapse an empty string to "absent", which is the shape a
    // deploy's `${VAR:-}` passthrough actually delivers for an unset
    // variable — hand-rolled `??` accepts `''` and silently configures the
    // app with nothing. `env.entry` returns `{}` or `{ key: value }` so a
    // key can be left OUT, which is how this config says "use the framework
    // default".
    ...env.intEntry('port', 'PORT', 3000),
    // Shared by the app logger and Fastify's request logging. `warn` keeps
    // request-level noise off while making every 500 visible.
    ...env.entry('logLevel', 'LOG_LEVEL', 'warn'),
  },
  // Database dialect (core >= 0.1.6, ADR-0001). Single-dialect per project:
  // this is the authoritative source the generator reads to emit
  // vendor-correct code, and the Database provider (packages/domain/src/db.ts)
  // imports the matching @hodor/core/db/<driver> adapter. Switching vendors is
  // this value + `hodor regen`, not a runtime toggle. Default: postgres.
  providers: {
    database: { driver: 'postgres' },
    storage: {
      default: 'fs',
      adapters: { fs: { driver: 'fs', root: process.env['STORAGE_ROOT'] ?? './storage' } },
    } as const,
    mail: { default: 'memory', adapters: { memory: { driver: 'memory' } } } as const,
  },
  // Site identity (core >= 0.1.3): who this site is and where its mail goes.
  // The Mail seam takes this as createMail(mailConfig, config.site) so
  // services never hardcode addresses — see @hodor/core's MailIdentity.
  // site: {
  //   name: 'Hodor App',
  //   ownerEmail: 'owner@example.com',
  //   mailFrom: 'noreply@example.com',
  // },
  // Cross-surface SSO handoff origins (core >= 0.7.1, identity >= 0.19.0):
  // one absolute URL per named surface, read from env — falls back to the
  // dev vite port per surface when unset. `env.entry` is what makes this
  // safe: a deploy passing the value through docker-compose's `${VAR:-}`
  // convention delivers an unset var as `''`, not `undefined`, and the
  // reader treats that as absent. Hand-rolling it with `??` does not, which
  // is why `hodor check` still bans `??` here for configs that do.
  // surfaces: {
  //   ...env.entry('admin', 'SURFACE_ADMIN_URL', 'http://localhost:5173'),
  // },
  // Run recording (core >= 3.7.0). Every job, consumer and subscriber gets a
  // run record and a guaranteed terminal state; the whole block is optional
  // and every field has a default, so this exists to make the one knob you
  // will actually reach for visible.
  //
  // RUN_LOG_LEVEL sets verbosity for run lines ONLY, overriding
  // server.logLevel. Keeping them separate is the point: raising the whole
  // app to `info` to watch runs also switches on a line per HTTP request and
  // buries the run timeline in exactly the noise `warn` exists to suppress.
  // Set app `warn` + runs `info` for full run timelines and no request noise.
  //
  // Takes a bare level, or `pattern:level` pairs matched on the run name —
  // `RUN_LOG_LEVEL='vulcan.*:debug,notify.*:warn'`, most specific winning.
  //
  // RUNNER_LOG_LEVEL is the same idea for the runner's OWN lines — its
  // heartbeat, and the started/stopped pair. Those belong to the process
  // rather than to any run, so no pattern can reach them. A bare level only;
  // the two are independent, so `RUNNER_LOG_LEVEL=debug` gets you beat data
  // without putting every run on the service at debug.
  runs: {
    ...env.entry('logLevel', 'RUN_LOG_LEVEL'),
    ...env.entry('runnerLogLevel', 'RUNNER_LOG_LEVEL'),
  },
  // `env.list` keeps the distinction these two depend on: unset means "mount
  // everything", while set-but-empty (`HODOR_APIS=`) means "mount nothing".
  // Collapsing them would make a deploy that clears the var silently run the
  // whole app.
  ...(env.list('HODOR_APIS') !== undefined ? { apis: env.list('HODOR_APIS') } : {}),
  ...(env.list('HODOR_CONSUMERS') !== undefined ? { consumers: env.list('HODOR_CONSUMERS') } : {}),
});
