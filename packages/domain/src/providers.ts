import { join } from 'node:path';
import { createMail, createStorage, env } from '@hodor/core';
import { createAlerts } from './alert/alertsProvider.js';
import {
  ansibleAdapter,
  createDeployments,
  githubBranchAdapter,
  releaseScriptAdapter,
  scriptAdapter,
} from './deploy/deployProvider.js';
import { createSecrets, instanceKey } from './secret/secretsProvider.js';
import { mycroftHome } from './home.js';

/**
 * The composition root for provider seams (spec §3.1): services import
 * explicitly — `import { storage, mail } from '#providers'` — and which
 * adapter runs is decided here, never at the call site. Env-driven like
 * #db (the layer law forbids domain → server, so the typed hodor.config
 * stays server-side); this file is owned code — grow adapters here.
 */

export const storage = createStorage({
  default: 'local',
  adapters: {
    local: { driver: 'fs', root: env.str('STORAGE_ROOT', './storage') },
  },
});

// SES_REGION flips mail to native AWS SES (omit the key pair to use the
// instance's IAM role, same convention as storage's S3 adapter above);
// else SMTP_TRANSPORT, a nodemailer transport as JSON, e.g.
// {"host":"smtp.example.com","port":587,"auth":{"user":"u","pass":"p"}};
// else mail is a dev-safe in-memory sink.
export const mail = createMail(
  process.env['SES_REGION']
    ? {
        default: 'ses',
        adapters: {
          memory: { driver: 'memory' },
          ses: {
            driver: 'ses' as const,
            region: process.env['SES_REGION'],
            ...(process.env['SES_ENDPOINT'] ? { endpoint: process.env['SES_ENDPOINT'] } : {}),
            ...(process.env['SES_ACCESS_KEY_ID'] && process.env['SES_SECRET_ACCESS_KEY']
              ? {
                  credentials: {
                    accessKeyId: process.env['SES_ACCESS_KEY_ID'],
                    secretAccessKey: process.env['SES_SECRET_ACCESS_KEY'],
                  },
                }
              : {}),
          },
        },
      }
    : process.env['SMTP_TRANSPORT']
      ? {
          default: 'smtp',
          adapters: {
            memory: { driver: 'memory' },
            smtp: {
              driver: 'nodemailer',
              transport: JSON.parse(process.env['SMTP_TRANSPORT']) as Record<string, unknown>,
            },
          },
        }
      : { default: 'memory', adapters: { memory: { driver: 'memory' } } },
);

// Where secret values are held. Mycroft keeps each secret's record itself and
// asks an adapter only for the value, so adapters can be added here (Infisical
// and Vaultwarden are planned) and a secret moved between them. The built-in
// adapter seals values under this instance's key: MYCROFT_SECRETS_KEY when
// set, otherwise a key file made on first use.
export const secrets = createSecrets({
  default: env.str('MYCROFT_SECRETS_ADAPTER', 'builtin'),
  adapters: {
    builtin: {
      driver: 'builtin',
      key: instanceKey({
        fromEnv: process.env['MYCROFT_SECRETS_KEY'],
        file: env.str('MYCROFT_SECRETS_KEY_FILE', join(mycroftHome(), 'secrets.key')),
      }),
    },
  },
});

// How the operator is told that something wants them when they are not looking
// at the console. MYCROFT_ALERTS is a comma-separated list of channels: "log"
// (the server's output) and "macos" (a notification on this Mac). The default
// is both on a Mac. Neither reaches a phone; a channel that does is still to
// be added here.
export const alerts = createAlerts({
  channels: env
    // Under test nothing is sent anywhere unless a test asks for it.
    .str(
      'MYCROFT_ALERTS',
      process.env['VITEST'] ? '' : process.platform === 'darwin' ? 'log,macos' : 'log',
    )
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean),
});

// How things are put where they run. One provider; each way of deploying is an
// adapter, chosen per target by the target's own record. The app stores' build
// services are adapters still to be added here.
export const deployments = createDeployments({
  adapters: [githubBranchAdapter, releaseScriptAdapter, scriptAdapter, ansibleAdapter],
});
