import {
  AnsibleSettingsSchema,
  ReleaseScriptSettingsSchema,
  ScriptSettingsSchema,
} from '@app/shared/deploy/deploy.schemas.js';

// The deployments provider: the one thing the rest of the code talks to when
// something is to be put somewhere.
//
// An ADAPTER knows one way of deploying (build images and run the app's
// release script on a box; run a list of commands). It does no work itself:
// from a target's settings and the release being made it writes a PLAN, an
// ordered list of shell steps, each naming the secrets it needs. The provider
// runs a plan the same way whichever adapter wrote it: one step at a time in
// a fresh work folder, secrets placed in the environment of only the steps
// that name them and taken out of everything recorded.
//
// So a plan can be shown before anything runs, a run is a record of steps and
// their output, and a new way of deploying is a new adapter here and nothing
// anywhere else.

export interface DeployStep {
  title: string;
  /** A shell command, run with the work folder as its directory. */
  command: string;
  /** Environment variable → the name of the secret whose value goes in it. */
  secrets?: Record<string, string>;
  /** Run even when an earlier step failed (tidying up). */
  always?: boolean;
}

export interface DeployRelease {
  /** The branch or tag being deployed. */
  ref: string;
  /** Unique to this deployment: a time and a short commit id, or the like. */
  id: string;
  /** Where the code is fetched from. */
  repo: string;
}

export interface DeployAdapter {
  readonly name: string;
  /** In a sentence, what this way of deploying does. */
  readonly describes: string;
  /** The steps for one release, or the reason the settings cannot produce them. */
  plan(settings: unknown, release: DeployRelease): DeployStep[] | { error: string };
}

export interface StepResult {
  title: string;
  ok: boolean;
  output: string;
  skipped?: boolean;
}

export interface DeployRunner {
  /** Run one command; resolves with its output and whether it succeeded. */
  (
    command: string,
    cwd: string,
    env: Record<string, string>,
  ): Promise<{ ok: boolean; output: string }>;
}

/** Take every copy of each value out of text. */
export function redactAll(text: string, values: readonly { name: string; value: string }[]) {
  return values.reduce(
    (out, { name, value }) =>
      value.length === 0 ? out : out.split(value).join(`[secret ${name}]`),
    text,
  );
}

export function createDeployments(config: { adapters: readonly DeployAdapter[] }) {
  const byName = new Map(config.adapters.map((adapter) => [adapter.name, adapter]));
  return {
    adapters: () => config.adapters.map(({ name, describes }) => ({ name, describes })),

    /** What deploying this release to this target would run. Nothing is run. */
    plan(adapter: string, settings: unknown, release: DeployRelease) {
      const found = byName.get(adapter);
      if (!found) return { error: `There is no way of deploying called "${adapter}".` };
      return found.plan(settings, release);
    },

    /**
     * Run a plan. Stops at the first failed step, except that steps marked
     * `always` still run. `reveal` answers a secret's value by name, or null
     * when it may not be had; a step whose secret is refused fails unrun.
     */
    async run(
      steps: readonly DeployStep[],
      work: {
        cwd: string;
        runner: DeployRunner;
        reveal: (secret: string) => Promise<string | null>;
        baseEnv: Record<string, string>;
        onStep?: (result: StepResult, index: number) => Promise<void> | void;
      },
    ): Promise<{ ok: boolean; steps: StepResult[] }> {
      const results: StepResult[] = [];
      const seen: { name: string; value: string }[] = [];
      let failed = false;
      for (const [index, step] of steps.entries()) {
        let result: StepResult;
        if (failed && !step.always) {
          result = { title: step.title, ok: false, skipped: true, output: '' };
        } else {
          const env = { ...work.baseEnv };
          let refused: string | null = null;
          for (const [variable, secret] of Object.entries(step.secrets ?? {})) {
            const value = await work.reveal(secret);
            if (value === null) {
              refused = secret;
              break;
            }
            env[variable] = value;
            seen.push({ name: secret, value });
          }
          if (refused !== null) {
            result = {
              title: step.title,
              ok: false,
              output: `Mycroft holds no usable secret called "${refused}".`,
            };
          } else {
            const ran = await work.runner(step.command, work.cwd, env);
            result = { title: step.title, ok: ran.ok, output: redactAll(ran.output, seen) };
          }
          if (!result.ok && !step.always) failed = true;
        }
        results.push(result);
        await work.onStep?.(result, index);
      }
      return { ok: !failed, steps: results };
    },
  };
}

export type Deployments = ReturnType<typeof createDeployments>;

const problems = (error: { issues: { path: PropertyKey[]; message: string }[] }) => ({
  error: `The target's settings are not complete: ${error.issues
    .map((issue) => `${issue.path.map(String).join('.') || 'settings'}: ${issue.message}`)
    .join('; ')}`,
});

/** Single-quote a value for the shell. */
export const q = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

const fetchStep = (release: DeployRelease): DeployStep => ({
  title: `Fetch ${release.ref}`,
  command: `git clone --quiet --depth 1 --branch ${q(release.ref)} ${q(release.repo)} src && git -C src rev-parse HEAD`,
});

// ---------------------------------------------------------------------------
// script: run the commands the target lists, in a fresh copy of the code.

export const scriptAdapter: DeployAdapter = {
  name: 'script',
  describes: 'Fetches the code and runs the commands the target lists, in order.',
  plan(settings, release) {
    const parsed = ScriptSettingsSchema.safeParse(settings);
    if (!parsed.success) return problems(parsed.error);
    return [
      fetchStep(release),
      ...parsed.data.commands.map(
        (command, index): DeployStep => ({
          title: `Command ${index + 1}: ${command.slice(0, 60)}`,
          command: `cd src && ${command}`,
          secrets: parsed.data.secrets,
        }),
      ),
    ];
  },
};

// ---------------------------------------------------------------------------
// releaseScript: what a Hodor app's deploy workflow does. Build the app and
// edge images, ship them to the box over ssh with the repo's own deploy files,
// and run its release.sh there (which migrates, switches, health-checks and
// puts the previous release back if the check fails).

export const releaseScriptAdapter: DeployAdapter = {
  name: 'releaseScript',
  describes:
    'Builds the app and edge images, ships them to the box over ssh and runs the repo’s release.sh there.',
  plan(settings, release) {
    const parsed = ReleaseScriptSettingsSchema.safeParse(settings);
    if (!parsed.success) return problems(parsed.error);
    const s = parsed.data;
    const dest = `${s.user}@${s.host}`;
    const tag = (kind: string) => `${s.image}-${kind}:${release.id}`;
    const known = s.hostKey
      ? '-o UserKnownHostsFile=known_hosts -o StrictHostKeyChecking=yes'
      : '-o UserKnownHostsFile=known_hosts -o StrictHostKeyChecking=accept-new';
    const ssh = `ssh -i deploy_key -o IdentitiesOnly=yes -o BatchMode=yes ${known}`;
    const scp = `scp -q -i deploy_key -o IdentitiesOnly=yes -o BatchMode=yes ${known}`;
    const key = { DEPLOY_SSH_KEY: s.sshKeySecret };
    const npm = { NPM_TOKEN: s.npmTokenSecret, NODE_AUTH_TOKEN: s.npmTokenSecret };
    const build = (target: string) =>
      `cd src && docker build --quiet --platform ${q(s.platform)} --secret id=npm_token,env=NPM_TOKEN --target ${target} -t ${q(tag(target))} .`;
    return [
      fetchStep(release),
      ...s.checks.map(
        (command, index): DeployStep => ({
          title: `Check ${index + 1}: ${command.slice(0, 60)}`,
          command: `cd src && ${command}`,
          secrets: npm,
        }),
      ),
      { title: 'Build the app image', command: build('app'), secrets: npm },
      { title: 'Build the edge image', command: build('edge'), secrets: npm },
      {
        title: 'Bundle the images',
        command: `docker save ${q(tag('app'))} ${q(tag('edge'))} -o release-bundle.tar`,
      },
      {
        title: 'Load the deploy key',
        // The key is written where only this user can read it, and removed in the last step.
        command: `umask 077 && printf '%s\\n' "$DEPLOY_SSH_KEY" > deploy_key${s.hostKey ? ` && printf '%s\\n' ${q(`${s.host} ${s.hostKey}`)} > known_hosts` : ''}`,
        secrets: key,
      },
      {
        title: `Ship the bundle and deploy files to ${s.host}`,
        command: [
          `${ssh} ${q(dest)} ${q(`mkdir -p ${s.dir}/deploy`)}`,
          `${scp} release-bundle.tar ${q(`${dest}:${s.dir}/release-bundle.tar`)}`,
          `${scp} ${s.files.map((file) => q(`src/${file}`)).join(' ')} ${q(`${dest}:${s.dir}/deploy/`)}`,
          `${ssh} ${q(dest)} ${q(`chmod +x ${s.dir}/deploy/release.sh ${s.dir}/deploy/rollback.sh`)}`,
        ].join(' && '),
      },
      {
        title: 'Run release.sh on the box',
        command: `${ssh} ${q(dest)} ${q(
          `APP_ENV=${s.appEnv} DEPLOY_DIR=${q(s.dir)} HEALTH_URL=${q(s.healthUrl)} bash ${s.dir}/deploy/release.sh ${s.dir}/release-bundle.tar ${release.id}`,
        )}`,
      },
      {
        title: 'Tidy up',
        always: true,
        command: [
          `(test -f deploy_key && ${ssh} ${q(dest)} ${q(`rm -f ${s.dir}/release-bundle.tar`)} || true)`,
          'rm -f deploy_key release-bundle.tar',
          `(docker image rm ${q(tag('app'))} ${q(tag('edge'))} >/dev/null 2>&1 || true)`,
        ].join('; '),
      },
    ];
  },
};

// ---------------------------------------------------------------------------
// ansible: bring machines to a known state with a playbook from the fetched
// code. For machines (app boxes, CI runners, nodes), not for releasing an app.

export const ansibleAdapter: DeployAdapter = {
  name: 'ansible',
  describes: 'Fetches the code and runs one of its Ansible playbooks against an inventory.',
  plan(settings, release) {
    const parsed = AnsibleSettingsSchema.safeParse(settings);
    if (!parsed.success) return problems(parsed.error);
    const s = parsed.data;
    // A secret reaches the playbook through the environment and a lookup, so
    // its value is never part of a command line.
    const secretNames = Object.entries(s.secretVars);
    const secrets = Object.fromEntries(
      secretNames.map(([, secret], index) => [`MYCROFT_VAR_${index}`, secret]),
    );
    const args = [
      `-i ${q(s.inventory)}`,
      q(s.playbook),
      ...(s.limit ? [`--limit ${q(s.limit)}`] : []),
      ...(s.check ? ['--check', '--diff'] : []),
      ...(s.sshKeySecret ? ['--private-key "$KEY"'] : []),
      ...Object.entries(s.vars).map(([name, value]) => `-e ${q(`${name}=${String(value)}`)}`),
      ...secretNames.map(
        ([name], index) => `-e ${q(`${name}={{ lookup("env", "MYCROFT_VAR_${index}") }}`)}`,
      ),
    ];
    return [
      fetchStep(release),
      ...(s.sshKeySecret
        ? [
            {
              title: 'Load the login key',
              command: `umask 077 && printf '%s\\n' "$DEPLOY_SSH_KEY" > deploy_key`,
              secrets: { DEPLOY_SSH_KEY: s.sshKeySecret },
            },
          ]
        : []),
      {
        title: `Run ${s.playbook}${s.check ? ' (changing nothing)' : ''}`,
        command: `KEY="$PWD/deploy_key"; cd ${q(`src/${s.dir}`)} && ANSIBLE_FORCE_COLOR=0 ansible-playbook ${args.join(' ')}`,
        secrets,
      },
      ...(s.sshKeySecret ? [{ title: 'Tidy up', always: true, command: 'rm -f deploy_key' }] : []),
    ];
  },
};
