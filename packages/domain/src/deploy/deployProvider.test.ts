import { describe, expect, it } from 'vitest';
import {
  ansibleAdapter,
  createDeployments,
  releaseScriptAdapter,
  scriptAdapter,
  type DeployStep,
} from './deployProvider.js';

const release = { ref: 'test', id: '20261213-abc1234', repo: 'https://example.test/app.git' };
const box = {
  host: '203.0.113.7',
  user: 'ubuntu',
  image: 'app',
  appEnv: 'test',
  sshKeySecret: 'deploy-key',
  npmTokenSecret: 'npm-token',
};

describe('the releaseScript adapter', () => {
  it('says what is missing instead of planning from half the settings', () => {
    const plan = releaseScriptAdapter.plan({ host: 'x' }, release);
    expect(plan).toHaveProperty('error');
    expect((plan as { error: string }).error).toContain('sshKeySecret');
  });

  it('plans fetch, build, ship, release and tidy, in that order', () => {
    const plan = releaseScriptAdapter.plan(box, release) as DeployStep[];
    expect(plan.map((step) => step.title)).toEqual([
      'Fetch test',
      'Build the app image',
      'Build the edge image',
      'Bundle the images',
      'Load the deploy key',
      'Ship the bundle and deploy files to 203.0.113.7',
      'Run release.sh on the box',
      'Tidy up',
    ]);
    expect(plan.at(-1)?.always).toBe(true);
  });

  it('gives each secret only to the steps that need it', () => {
    const plan = releaseScriptAdapter.plan(
      { ...box, checks: ['pnpm test'] },
      release,
    ) as DeployStep[];
    const withKey = plan.filter((step) => step.secrets?.['DEPLOY_SSH_KEY']).map((s) => s.title);
    expect(withKey).toEqual(['Load the deploy key']);
    expect(plan.find((s) => s.title.startsWith('Check 1'))?.secrets).toHaveProperty('NPM_TOKEN');
    expect(plan.find((s) => s.title.startsWith('Run release.sh'))?.secrets).toBeUndefined();
  });

  it('pins the host key when one is given', () => {
    const pinned = releaseScriptAdapter.plan({ ...box, hostKey: 'ssh-ed25519 AAAA' }, release);
    expect(JSON.stringify(pinned)).toContain('StrictHostKeyChecking=yes');
    expect(JSON.stringify(releaseScriptAdapter.plan(box, release))).toContain('accept-new');
  });
});

describe('the ansible adapter', () => {
  const plan = ansibleAdapter.plan(
    {
      playbook: 'playbooks/ci-runner.yml',
      inventory: 'inventories/emagineer.yml',
      limit: 'runner1',
      vars: { github_runner_url: 'https://github.com/x' },
      secretVars: { github_runner_token: 'runner-token' },
    },
    release,
  ) as DeployStep[];
  const run = plan.find((step) => step.title.startsWith('Run '));

  it('keeps a secret out of the command line and hands it over by name', () => {
    expect(run?.secrets).toEqual({ MYCROFT_VAR_0: 'runner-token' });
    expect(run?.command).toContain('lookup("env", "MYCROFT_VAR_0")');
    expect(run?.command).toContain('--limit');
  });

  it('uses this user’s own keys unless a key secret is named', () => {
    expect(plan.map((step) => step.title)).toEqual(['Fetch test', 'Run playbooks/ci-runner.yml']);
  });
});

describe('running a plan', () => {
  const deployments = createDeployments({ adapters: [scriptAdapter, releaseScriptAdapter] });
  const steps: DeployStep[] = [
    { title: 'one', command: 'one' },
    { title: 'two', command: 'two', secrets: { TOKEN: 'npm-token' } },
    { title: 'three', command: 'three' },
    { title: 'tidy', command: 'tidy', always: true },
  ];
  const work = (fail: string | null, reveal: (name: string) => Promise<string | null>) => {
    const ran: { command: string; env: Record<string, string> }[] = [];
    return {
      ran,
      cwd: '/work',
      baseEnv: { PATH: '/bin' },
      reveal,
      runner: async (command: string, _cwd: string, env: Record<string, string>) => {
        ran.push({ command, env });
        return { ok: command !== fail, output: `ran ${command} with ${env['TOKEN'] ?? 'nothing'}` };
      },
    };
  };

  it('runs every step, the secret only where named, and never records its value', async () => {
    const w = work(null, async () => 's3cr3t');
    const result = await deployments.run(steps, w);
    expect(result.ok).toBe(true);
    expect(w.ran.map((r) => r.env['TOKEN'])).toEqual([undefined, 's3cr3t', undefined, undefined]);
    expect(result.steps[1]?.output).toBe('ran two with [secret npm-token]');
  });

  it('stops at a failed step but still tidies up', async () => {
    const w = work('two', async () => 's3cr3t');
    const result = await deployments.run(steps, w);
    expect(result.ok).toBe(false);
    expect(w.ran.map((r) => r.command)).toEqual(['one', 'two', 'tidy']);
    expect(result.steps[2]).toMatchObject({ skipped: true });
  });

  it('fails a step unrun when its secret may not be had', async () => {
    const w = work(null, async () => null);
    const result = await deployments.run(steps, w);
    expect(result.ok).toBe(false);
    expect(w.ran.map((r) => r.command)).toEqual(['one', 'tidy']);
  });

  it('refuses a way of deploying it does not have', () => {
    expect(deployments.plan('carrier-pigeon', {}, release)).toHaveProperty('error');
  });
});
