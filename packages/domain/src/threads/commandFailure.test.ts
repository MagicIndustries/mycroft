import { describe, expect, it } from 'vitest';
import { PR_BODY_MAX, attempt, errorText, prBody, shownCommand } from './commandFailure.js';

describe('a command Mycroft ran that failed', () => {
  it('shows the command as typed, with a long body left out', () => {
    expect(
      shownCommand('gh', [
        'pr',
        'create',
        '--title',
        'Release Pipeline',
        '--body',
        'x'.repeat(70000),
      ]),
    ).toBe('gh pr create --title "Release Pipeline" --body <70000 characters>');
  });

  it('keeps what the command said', () => {
    expect(errorText({ stderr: 'Body is too long (maximum is 65536 characters)\n' }, 1000)).toBe(
      'Body is too long (maximum is 65536 characters)',
    );
    expect(errorText({ stderr: '', killed: true }, 60_000)).toBe('no answer within 60 seconds');
    expect(errorText({ code: 'ENOENT', message: 'spawn gh ENOENT' }, 1000)).toContain(
      'not installed',
    );
  });

  it('says what was run and what it said when a real command fails', async () => {
    const result = await attempt('git', ['no-such-command'], { timeout: 10_000 });
    expect('failed' in result && result.failed).toMatch(
      /not a git command[\s\S]*Command: git no-such-command/,
    );
  });

  it("cuts a description to GitHub's limit and says so", () => {
    expect(prBody('short', 'More in thread 1.')).toBe('short');
    const cut = prBody('x'.repeat(PR_BODY_MAX + 5), 'More in thread 1.');
    expect(cut.length).toBe(PR_BODY_MAX);
    expect(cut.endsWith('More in thread 1.)')).toBe(true);
  });
});
