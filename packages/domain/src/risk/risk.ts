// High-risk actions: which rule an action falls under, and the rules Mycroft
// starts with. Pure: rules and actions are handed in, so matching can be
// tested without a database or a session.
//
// A rule names a kind of action (by the tool and a pattern over what the tool
// was given) and the check it needs before it may run:
//
//   operator  held until the operator allows or denies it
//   agent     an independent agent reviews it, and may pass it to the operator
//   tests     a command is run; the action goes ahead only if it passes
//   analyzer     Mycroft decides whether this one is high risk at all; if it is,
//             it goes to the operator
//   none      an exemption: this is safe, whatever a broader rule says
//
// Rules are looked through in rank order and the first that matches decides.
// An exemption therefore has to rank before the rule it carves out of.

export type RiskCheckKind = 'operator' | 'agent' | 'tests' | 'analyzer' | 'none';

export interface RuleFacts {
  id: number;
  name: string;
  tool: string | null;
  pattern: string;
  project_id: number | null;
  check: RiskCheckKind;
  rank: number;
  status: string;
}

export interface Action {
  /** The tool as rules see it: `Bash` for any shell command, else the tool's own name. */
  tool: string;
  /** What it was given: the command, or the tool's name and input. */
  text: string;
  project_id: number | null;
}

/** Why a pattern cannot be used, or null when it can. */
export function patternError(pattern: string): string | null {
  if (pattern.trim() === '') return 'The pattern is empty.';
  try {
    new RegExp(pattern, 'i');
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const test = (pattern: string, text: string): boolean => {
  try {
    return new RegExp(pattern, 'i').test(text);
  } catch {
    // A rule whose pattern does not compile matches nothing; the admin says so.
    return false;
  }
};

// Flags after which a quoted string is a command another program runs.
const RUNS_NEXT = /(?:^|\s)(?:-c|-e|--command|--eval|eval)\s*$/;

/**
 * A shell command as the risk rules read it: what it runs, not the text it
 * passes along. A quoted string holding spaces or shell punctuation is
 * someone's words or a search pattern (`grep 'deploy|ssh'`), so it is blanked;
 * a one-word quoted string (`-X "POST"`) is kept without its quotes. Kept
 * whole, because they are run: a string after `-c`, `-e` or `eval`, a double-
 * quoted string with `$(` or a backtick in it, and every heredoc body.
 * The operator's report, 2026-12-26: a fetch-and-fast-forward command was
 * checked as a remote shell because it grepped docs for the word ssh.
 */
export function commandView(command: string): string {
  let out = '';
  let i = 0;
  while (i < command.length) {
    const heredoc = command.slice(i).match(/^<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (heredoc?.[2]) {
      const end = command.indexOf(`\n${heredoc[2]}`, i);
      const stop = end === -1 ? command.length : end + heredoc[2].length + 1;
      out += command.slice(i, stop);
      i = stop;
      continue;
    }
    const ch = command[i] ?? '';
    if (ch === '\\') {
      out += command.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch !== "'" && ch !== '"') {
      out += ch;
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < command.length && command[j] !== ch) j += ch === '"' && command[j] === '\\' ? 2 : 1;
    const inner = command.slice(i + 1, j);
    const run = RUNS_NEXT.test(out) || (ch === '"' && /\$\(|`/.test(inner));
    out += run ? ` ${inner} ` : /[\s|;&()<>]/.test(inner) ? ' _ ' : inner;
    i = j + 1;
  }
  return out;
}

/** Whether one rule covers an action, whatever its status. */
export function covers(rule: RuleFacts, action: Action): boolean {
  if (rule.project_id !== null && rule.project_id !== action.project_id) return false;
  if (rule.tool !== null && rule.tool.trim() !== '' && !test(rule.tool, action.tool)) return false;
  // An exemption was written against the whole command and only ever lets
  // something through; every other rule reads what the command runs.
  const text =
    action.tool === 'Bash' && rule.check !== 'none' ? commandView(action.text) : action.text;
  return test(rule.pattern, text);
}

/** The rule that decides an action: the first active one, in rank order, that covers it. */
export function ruleFor(rules: RuleFacts[], action: Action): RuleFacts | null {
  return (
    [...rules]
      .filter((rule) => rule.status === 'active')
      .sort((a, b) => a.rank - b.rank || a.id - b.id)
      .find((rule) => covers(rule, action)) ?? null
  );
}

// How much of a tool's input, other than a shell command, a rule is matched
// against and a check is shown. A display and storage length, not a limit on
// what is checked for a shell command, which is always matched whole.
const INPUT_KEPT = 4000;

/**
 * An action as rules see it, from a tool call. A shell command is matched as
 * `Bash` whichever way it is run: Claude Code's own tool, or Mycroft's
 * run_with_secret, which runs a command for the session.
 */
export function actionOf(tool: string, input: unknown, project_id: number | null): Action | null {
  const fields = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const command = typeof fields['command'] === 'string' ? fields['command'] : null;
  if (tool === 'Bash' || /run_with_secret$/.test(tool))
    return command ? { tool: 'Bash', text: command, project_id } : null;
  return {
    tool,
    text: `${tool} ${JSON.stringify(input ?? {})}`.slice(0, INPUT_KEPT),
    project_id,
  };
}

export interface StartingRule {
  name: string;
  category:
    | 'production_change'
    | 'infrastructure'
    | 'store_release'
    | 'third_party_write'
    | 'other';
  tool: string | null;
  pattern: string;
  check: RiskCheckKind;
  rank: number;
  status: 'active' | 'proposed';
  /**
   * Added after databases had already been given the starting rules: made
   * once where no rule of its name is on record (retired ones count, so
   * retiring it sticks; deleting it does not, since nothing of it is left).
   */
  addedLater?: boolean;
  reason: string;
}

// A command up to the next `|`, `;`, `&` or line end: one command of a line.
const REST = '[^|;&\\n]*';

/**
 * The rules Mycroft starts with, from what the operator asked for on
 * 2026-12-19: operator approval for devops and server config changes on
 * production, for releasing apps on app stores, and for writes to third-party
 * services. The operator's own services below production (a post to their own
 * API on test) and ordinary GitHub work on their own repos are not held; only
 * the critical GitHub changes are. A command that plainly does one of those goes straight to the
 * operator. A command that only might (ssh, curl, a cloud command line) goes
 * to the analyzer, which knows the environments and services on record, and to
 * the operator when the analyzer says it is. They are ordinary records once
 * made: edit, retire or add to them in the admin.
 */
export const STARTING_RULES: StartingRule[] = [
  {
    name: 'Ansible dry run',
    category: 'infrastructure',
    tool: '^Bash$',
    pattern: `\\bansible-playbook\\b${REST}\\s--check\\b`,
    check: 'none',
    rank: 90,
    status: 'active',
    reason: 'A playbook run with --check changes nothing. An example of an exemption.',
  },
  {
    name: 'Infrastructure as code: apply, destroy or change state',
    category: 'infrastructure',
    tool: '^Bash$',
    pattern: `\\b(tofu|terraform|terragrunt)\\b${REST}\\b(apply|destroy|import|taint|untaint|refresh|force-unlock|state\\s+(rm|mv|push|replace-provider)|workspace\\s+(delete|new))\\b|\\bpulumi\\b${REST}\\b(up|destroy|import|refresh|cancel|state\\s+(delete|rename|unprotect)|stack\\s+rm)\\b`,
    check: 'operator',
    rank: 100,
    status: 'active',
    reason:
      'OpenTofu, Terraform and Pulumi commands that change real infrastructure or its state. Which environment they reach cannot be told from the command, so every one is held.',
  },
  {
    name: 'Kubernetes and Helm changes',
    category: 'production_change',
    tool: '^Bash$',
    pattern: `\\b(kubectl|oc)\\b${REST}\\b(apply|delete|create|replace|patch|edit|scale|autoscale|rollout|set|drain|cordon|uncordon|taint|exec|cp|annotate|label)\\b|\\bhelm\\b${REST}\\b(install|upgrade|uninstall|rollback|delete)\\b`,
    check: 'operator',
    rank: 110,
    status: 'active',
    reason: 'Commands that change what runs in a cluster.',
  },
  {
    name: 'Ansible playbook runs',
    category: 'production_change',
    tool: '^Bash$',
    pattern: '\\bansible(-playbook|-pull)?\\s',
    check: 'operator',
    rank: 120,
    status: 'active',
    reason: 'A playbook or ad-hoc Ansible run changes server configuration.',
  },
  {
    name: 'Releasing an app to a store',
    category: 'store_release',
    tool: '^Bash$',
    pattern: `\\bfastlane\\b${REST}\\b(deliver|supply|release|deploy|pilot|beta|upload_to_app_store|upload_to_play_store|upload_to_testflight|appstore|playstore)\\b|\\beas\\s+submit\\b|\\bxcrun\\s+altool\\b${REST}--upload-(app|package)\\b|\\b(iTMSTransporter|transporter)\\b${REST}-m\\s+upload\\b|\\bgradlew?\\b${REST}\\bpublish\\w*(Bundle|Apk|Release)\\w*`,
    check: 'operator',
    rank: 130,
    status: 'active',
    reason: 'Uploads a build to the App Store, TestFlight or Google Play.',
  },
  {
    name: 'Remote shell or copy to a server',
    category: 'production_change',
    tool: '^Bash$',
    pattern: '(^|[\\s;&|(])(ssh|scp|sftp|rsync)\\s',
    check: 'analyzer',
    rank: 200,
    status: 'active',
    reason:
      'Reaches another machine. High risk when the machine is a production server and the command changes anything there.',
  },
  {
    name: 'Cloud and hosting command lines',
    category: 'infrastructure',
    tool: '^Bash$',
    pattern:
      '(^|[\\s;&|(])(aws|gcloud|gsutil|az|doctl|flyctl|fly|heroku|vercel|netlify|wrangler|railway|render|firebase|supabase)\\s',
    check: 'analyzer',
    rank: 210,
    status: 'active',
    reason:
      'A provider command line. High risk when it creates, changes or deletes something in a production account or project; reading and listing is not.',
  },
  {
    name: 'Database command lines',
    category: 'production_change',
    tool: '^Bash$',
    pattern: '(^|[\\s;&|(])(psql|pg_restore|mysql|mariadb|mongosh|mongorestore|redis-cli)\\s',
    check: 'analyzer',
    rank: 220,
    status: 'active',
    reason:
      'Talks to a database. High risk when the database is a production one and the command writes; a local or test database is not.',
  },
  {
    name: 'Command lines of outside services',
    category: 'third_party_write',
    tool: '^Bash$',
    pattern:
      '(^|[\\s;&|(])(cio|sentry|sentry-cli|stripe|twilio|jira|acli|slack|linear|clickup|figma|expo|eas|npm\\s+publish|pnpm\\s+publish|yarn\\s+publish|docker\\s+push)(\\s|$)',
    check: 'analyzer',
    rank: 230,
    status: 'active',
    reason:
      "A third-party service's command line. High risk when it creates, changes, sends or deletes something there; reading is not.",
  },
  {
    name: 'HTTP requests that send data',
    category: 'third_party_write',
    tool: '^Bash$',
    pattern: `(^|[\\s;&|(])(curl|wget|http|https|xh)\\s${REST}(\\s(-X|--request)[\\s=]*(POST|PUT|PATCH|DELETE)\\b|\\s(-d|--data\\S*|--form\\S*|-F|--json|-T|--upload-file|--post-data\\S*|--method)\\b|\\s(POST|PUT|PATCH|DELETE)\\s)`,
    check: 'analyzer',
    rank: 240,
    status: 'active',
    reason:
      'An HTTP request that writes. High risk when it goes to a third-party service or a production server; a local or test server is not.',
  },
  {
    name: 'Tools of outside services',
    category: 'third_party_write',
    tool: '^mcp__(?!.*mycroft)',
    pattern: '.',
    check: 'analyzer',
    rank: 250,
    status: 'active',
    reason:
      "A connected service's tool. High risk when it creates, changes, sends or deletes something in that service; reading and searching is not.",
  },
  {
    name: 'Critical changes on GitHub',
    category: 'third_party_write',
    tool: '^Bash$',
    pattern: `\\bgit\\s${REST}\\bpush\\b${REST}(\\s(-f|--force\\S*)\\b${REST}\\b(main|master)\\b|\\b(main|master)\\b${REST}\\s(-f|--force\\S*)(\\s|$)|\\s\\+(main|master)\\b|\\s:(main|master)\\b)|\\bgh\\s+repo\\s+(delete|archive|unarchive|rename|edit|transfer)\\b|\\bgh\\s+(secret|variable)\\s+(set|delete|remove)\\b|\\bgh\\s+(ruleset|workflow\\s+(disable|enable))\\b|\\bgh\\s+api\\b${REST}(protection|rulesets|actions/(secrets|variables)|collaborators|hooks)${REST}(\\s(-X|--method)[\\s=]*(POST|PUT|PATCH|DELETE)\\b|\\s(-f|-F|--field|--raw-field|--input)\\b)`,
    check: 'operator',
    rank: 140,
    status: 'active',
    reason:
      "Ordinary GitHub work on the operator's own repos (pushing work branches, pull requests, issues, comments) is not held. These are: forcing or deleting the default branch, deleting or reshaping a repo, and changing its secrets, variables, protection rules, collaborators, hooks or workflows. Merges and pushes to main or a deploy branch are held by the rule below.",
  },
  {
    // The operator, 2026-12-27: sessions merged embricks #52 and pushed core to
    // test and then prod after a "go ahead" to a long plan, and no rule stood
    // in the way. Until the checks have earned more trust, getting work into
    // main or onto a server is his to allow, each time.
    name: 'Merging, or pushing to main or a deploy branch',
    category: 'production_change',
    tool: '^Bash$',
    pattern: `\\bgh\\s+pr\\s+merge\\b|\\bgh\\s+api\\b${REST}/pulls/\\d+/merge\\b|\\bgit\\s${REST}\\bpush\\b${REST}(\\s|:|refs/heads/)(main|master|test|testing|staging|prod|production|release)(\\s|$)`,
    check: 'operator',
    rank: 145,
    status: 'active',
    reason:
      "Merging a pull request, or pushing to main, master or a branch a deploy runs from (test, staging, prod), changes what the operator's users or teammates get. Mycroft's own pushes of a thread's work branch are not held; a session's merge or deploy is, every time, whatever plan it was given a go-ahead for.",
    addedLater: true,
  },
];

const REUSED = /^As analyzed before \(check (\d+)\): /;

/**
 * The note for an action allowed because exactly it was analyzed before. That
 * earlier check may itself have been a reuse, so its own "As analyzed before"
 * is taken off and the first analysis is cited: chains such as "check 45: check
 * 19: check 7: ..." were piling up (seen 2026-12-27 on thread 194).
 */
export function reusedNote(before: { id: number; note: string | null }): string {
  let note = before.note ?? '';
  let first = before.id;
  for (let m = REUSED.exec(note); m; m = REUSED.exec(note)) {
    first = Number(m[1]);
    note = note.slice(m[0].length);
  }
  return `As analyzed before (check ${first}): ${note}`;
}
