import { describe, expect, it } from 'vitest';
import { githubBranchAdapter, githubSlug } from './deployProvider.js';

describe('deploying from a branch', () => {
  it('reads the GitHub repo from its remote', () => {
    expect(githubSlug('git@github.com:MagicIndustries/emagineer-core.git')).toBe(
      'MagicIndustries/emagineer-core',
    );
    expect(githubSlug('https://github.com/o/r')).toBe('o/r');
    expect(githubSlug('git@gitlab.com:o/r.git')).toBeNull();
  });

  it('pushes, follows the workflow run of that commit, then checks health', () => {
    const plan = githubBranchAdapter.plan(
      { branch: 'test', workflow: 'deploy-test.yml', healthUrl: 'https://x.example/healthz' },
      { ref: 'main', id: 'r1', repo: 'git@github.com:o/r.git' },
    );
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.map((s) => s.title)).toEqual([
      'Fetch main',
      'Wait for its checks',
      'Push main to test',
      'Wait for deploy-test.yml',
      'Check health',
    ]);
    expect(plan[2]?.command).toContain("FETCH_HEAD:refs/heads/'test'");
    expect(plan[3]?.command).toContain('select(.headSha==\\"$SHA\\")');
  });

  it('says what is missing from its settings', () => {
    const plan = githubBranchAdapter.plan(
      { branch: 'test' },
      { ref: 'main', id: 'r1', repo: 'git@github.com:o/r.git' },
    );
    expect('error' in plan && plan.error).toContain('workflow');
  });
});
