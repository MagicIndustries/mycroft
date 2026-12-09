import { createMail, createStorage, env } from '@hodor/core';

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
