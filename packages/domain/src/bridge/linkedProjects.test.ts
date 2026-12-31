import { describe, expect, it } from 'vitest';
import { unlinked } from './linkedProjects.js';

const home = '/Users/x/.claude/projects';
const dirs = ['/Users/x/.mycroft/accounts/one', '/Users/x/.mycroft/accounts/two'];

describe('unlinked', () => {
  it("names the real folder in place of a login folder's link, every time it appears", () => {
    expect(
      unlinked(
        "D=/Users/x/.mycroft/accounts/one/projects/-p/abc/tool-results; sed -n '/a/,$p' $D/f.txt; cat /Users/x/.mycroft/accounts/two/projects/-p/abc/tool-results/g.txt",
        dirs,
        home,
      ),
    ).toBe(
      "D=/Users/x/.claude/projects/-p/abc/tool-results; sed -n '/a/,$p' $D/f.txt; cat /Users/x/.claude/projects/-p/abc/tool-results/g.txt",
    );
  });

  it('leaves every other command as it was', () => {
    const command = 'cat /Users/x/.mycroft/accounts/one/settings.json; ls projects/';
    expect(unlinked(command, dirs, home)).toBe(command);
    expect(unlinked('ls /Users/x/.claude/projects/-p', ['/Users/x/.claude'], home)).toBe(
      'ls /Users/x/.claude/projects/-p',
    );
  });
});
