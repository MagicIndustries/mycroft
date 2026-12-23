import { describe, expect, it } from 'vitest';
import { branchUrl, commitUrl, linkText, pullRequestsIn, webUrlOf } from './gitLinks.js';

const WEB = 'https://github.com/MagicIndustries/mycroft';

describe('git links', () => {
  it('reads a repo’s web address from any form of remote', () => {
    expect(webUrlOf('git@github.com:MagicIndustries/mycroft.git')).toBe(WEB);
    expect(webUrlOf('https://github.com/MagicIndustries/mycroft.git')).toBe(WEB);
    expect(webUrlOf('https://github.com/MagicIndustries/mycroft/')).toBe(WEB);
    expect(webUrlOf('ssh://git@github.com/MagicIndustries/mycroft.git')).toBe(WEB);
    expect(webUrlOf('/Users/someone/repos/relay')).toBeNull();
    expect(webUrlOf(null)).toBeNull();
  });

  it('builds the page of a commit and of a branch with slashes in its name', () => {
    expect(commitUrl(WEB, '1a2b3c4')).toBe(`${WEB}/commit/1a2b3c4`);
    expect(branchUrl(WEB, 'feat/agent record')).toBe(`${WEB}/tree/feat/agent%20record`);
  });

  it('links a whole address, and names a pull request by repo and number', () => {
    expect(linkText(`Opened ${WEB}/pull/12. See https://example.com/a?b=1, too`)).toEqual([
      { text: 'Opened ' },
      { text: 'mycroft#12', href: `${WEB}/pull/12`, kind: 'pull' },
      { text: '. See ' },
      { text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1', kind: 'link' },
      { text: ', too' },
    ]);
  });

  it('links a named commit and a numbered pull request only when the repo is known', () => {
    const text = 'Settled in commit 1a2b3c4d, then PR #12 was merged';
    expect(linkText(text)).toEqual([{ text }]);
    expect(linkText(text, WEB)).toEqual([
      { text: 'Settled in commit ' },
      { text: '1a2b3c4d', href: `${WEB}/commit/1a2b3c4d`, kind: 'commit' },
      { text: ', then PR ' },
      { text: '#12', href: `${WEB}/pull/12`, kind: 'pull' },
      { text: ' was merged' },
    ]);
  });

  it('links a branch named as one, and a thread branch anywhere, only when the repo is known', () => {
    const text =
      'Made the folder ready on the branch mycroft/t313-trial-of-parallel, and merged branch `feat/plan-records`. The branch was pushed.';
    expect(linkText(text)).toEqual([{ text }]);
    expect(linkText(text, WEB)).toEqual([
      { text: 'Made the folder ready on the branch ' },
      {
        text: 'mycroft/t313-trial-of-parallel',
        href: `${WEB}/tree/mycroft/t313-trial-of-parallel`,
        kind: 'branch',
      },
      { text: ', and merged branch `' },
      { text: 'feat/plan-records', href: `${WEB}/tree/feat/plan-records`, kind: 'branch' },
      { text: '`. The branch was pushed.' },
    ]);
    expect(linkText('Its work is on mycroft/t42-fix-icon.', WEB)).toEqual([
      { text: 'Its work is on ' },
      { text: 'mycroft/t42-fix-icon', href: `${WEB}/tree/mycroft/t42-fix-icon`, kind: 'branch' },
      { text: '.' },
    ]);
  });

  it('leaves ordinary words that happen to be hexadecimal alone', () => {
    expect(linkText('the facade and a decade of deadbeef', WEB)).toEqual([
      { text: 'the facade and a decade of deadbeef' },
    ]);
  });

  it('lists each pull request once', () => {
    expect(
      pullRequestsIn([`${WEB}/pull/12 opened`, `see ${WEB}/pull/12/files and PR #13`], WEB),
    ).toEqual([
      { href: `${WEB}/pull/12`, label: 'mycroft#12' },
      { href: `${WEB}/pull/13`, label: 'mycroft#13' },
    ]);
  });
});
