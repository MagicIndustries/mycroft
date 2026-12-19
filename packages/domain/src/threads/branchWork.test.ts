import { describe, expect, it } from 'vitest';
import { type BranchWork, branchLine } from './branchWork.js';

const work: BranchWork = {
  repo: 'mycroft',
  branch: 't154-butler-voice',
  web: 'https://github.com/MagicIndustries/mycroft',
  ahead: 1,
  commits: [{ sha: 'd92ce8e', subject: 'docs: butler voice research' }],
  latestAt: new Date('2026-12-19T04:00:00Z'),
  pushed: 'no',
  landed: false,
  uncommitted: 0,
};

describe('branchLine', () => {
  it('says a commit that is only on this machine is not pushed, and links nothing', () => {
    const line = branchLine(work);
    expect(line).toContain('the branch `t154-butler-voice` of mycroft: 1 commit, not pushed');
    expect(line).toContain('- `d92ce8e` docs: butler voice research');
    expect(line).not.toContain('https://');
  });

  it('links the branch and its commits once the remote has them', () => {
    const line = branchLine({ ...work, pushed: 'yes' });
    expect(line).toContain(
      '[`t154-butler-voice`](https://github.com/MagicIndustries/mycroft/tree/t154-butler-voice)',
    );
    expect(line).toContain(
      '[`d92ce8e`](https://github.com/MagicIndustries/mycroft/commit/d92ce8e)',
    );
    expect(line).toContain('pushed, not merged');
  });

  it('says when the work is on the default branch', () => {
    expect(branchLine({ ...work, pushed: 'yes', landed: true })).toContain(
      'and is on the default branch',
    );
  });

  it('counts commits beyond those it names, and files not committed', () => {
    const line = branchLine({ ...work, ahead: 7, uncommitted: 2 });
    expect(line).toContain('7 commits');
    expect(line).toContain('- and 6 earlier');
    expect(line).toContain('2 files are changed and not committed.');
  });
});
