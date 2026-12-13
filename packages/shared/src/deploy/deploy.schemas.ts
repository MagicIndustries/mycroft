import { z } from 'zod';

// What each way of deploying needs to be told about a target. Held as the
// target's `settings`; the adapter of the same name reads them
// (domain/src/deploy/deployProvider.ts).

export const ScriptSettingsSchema = z.object({
  /** Commands run in order inside the fetched code. */
  commands: z.array(z.string().min(1)).min(1, 'List at least one command'),
  /** Environment variable → secret name, given to every command. */
  secrets: z.record(z.string(), z.string()).default({}),
});

export const ReleaseScriptSettingsSchema = z.object({
  /** The box: its address and the user that deploys. */
  host: z.string().min(1, 'Say which host'),
  user: z.string().min(1, 'Say which user'),
  /** The app folder on the box, under the user's home unless absolute. */
  dir: z.string().min(1).default('app'),
  /** The name images are tagged with: <image>-app and <image>-edge. */
  image: z.string().min(1, 'Say what the images are called'),
  /** The architecture the box runs, as docker names it. */
  platform: z.string().min(1).default('linux/amd64'),
  /** release.sh's APP_ENV on the box. */
  appEnv: z.string().min(1, 'Say which APP_ENV the box runs under'),
  /** The health address release.sh checks; its own default when empty. */
  healthUrl: z.string().default(''),
  /** The host's public key line, as in known_hosts. Empty trusts the key first seen. */
  hostKey: z.string().default(''),
  /** Commands run in the fetched code before anything is built (install, checks). */
  checks: z.array(z.string().min(1)).default([]),
  /** Repo files shipped beside the images. */
  files: z
    .array(z.string().min(1))
    .default([
      'deploy/release.sh',
      'deploy/rollback.sh',
      'deploy/docker-compose.prod.yml',
      'deploy/docker-compose.localdb.yml',
    ]),
  /** The secret holding the private key that may log in to the box. */
  sshKeySecret: z.string().min(1, 'Name the secret that holds the deploy key'),
  /** The secret holding a token that can read the private packages the build installs. */
  npmTokenSecret: z.string().min(1, 'Name the secret that holds the packages token'),
});
