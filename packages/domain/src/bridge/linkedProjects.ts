import { homedir } from 'node:os';
import { join } from 'node:path';

// A login folder's `projects` is a link to ~/.claude/projects (claudeCode.ts,
// shareProjects). Claude Code tells a session where its own saved output is by
// the login folder's path, so the session reads it back through the link, and
// Claude Code asks permission for some commands on a path that runs through a
// link: `sed -n '/x/,$p' <file>` is asked about, the same command on the real
// path is not, and no allow rule or added folder stops it asking. Tried on
// Claude Code 2.1.358, 2026-12-31; it is why workers in threads 420, 533 and
// 595 stopped on requests to read their own output. So a command that names
// the link is given the real path before it runs.

/** Where every login's sessions really keep their files. */
export const projectsHome = (): string => join(homedir(), '.claude', 'projects');

/** The command with each login folder's `projects` link replaced by the real folder. */
export function unlinked(command: string, configDirs: readonly string[], home: string): string {
  let out = command;
  for (const dir of configDirs) {
    const link = join(dir, 'projects');
    if (link === home) continue;
    out = out.split(`${link}/`).join(`${home}/`);
  }
  return out;
}
