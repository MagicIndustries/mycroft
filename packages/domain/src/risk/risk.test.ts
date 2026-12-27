import { describe, expect, it } from 'vitest';
import {
  actionOf,
  covers,
  patternError,
  reusedNote,
  ruleFor,
  STARTING_RULES,
  type Action,
  type RuleFacts,
} from './risk.js';

const rules: RuleFacts[] = STARTING_RULES.map((rule, i) => ({
  id: i + 1,
  name: rule.name,
  tool: rule.tool,
  pattern: rule.pattern,
  project_id: null,
  check: rule.check,
  rank: rule.rank,
  status: rule.status,
}));
const bash = (text: string): Action => ({ tool: 'Bash', text, project_id: 7 });
const decided = (action: Action) => {
  const rule = ruleFor(rules, action);
  return rule ? `${rule.check}: ${rule.name}` : null;
};

describe('the starting rules', () => {
  it('all have patterns that compile', () => {
    for (const rule of STARTING_RULES) {
      expect(patternError(rule.pattern), rule.name).toBeNull();
      if (rule.tool) expect(patternError(rule.tool), rule.name).toBeNull();
    }
  });

  it('hold infrastructure changes for the operator and let reads through', () => {
    expect(decided(bash('tofu apply -auto-approve'))).toMatch(/^operator: Infrastructure/);
    expect(decided(bash('cd infra && terraform -chdir=prod destroy'))).toMatch(/^operator/);
    expect(decided(bash('terraform state rm aws_instance.web'))).toMatch(/^operator/);
    expect(decided(bash('pulumi up --yes'))).toMatch(/^operator/);
    expect(decided(bash('tofu plan -out=plan.bin'))).toBeNull();
    expect(decided(bash('terraform fmt && terraform validate'))).toBeNull();
    expect(decided(bash('tofu init; echo apply'))).toBeNull();
  });

  it('hold cluster and server configuration changes', () => {
    expect(decided(bash('kubectl -n prod apply -f deploy.yaml'))).toMatch(/^operator: Kubernetes/);
    expect(decided(bash('helm upgrade api ./chart'))).toMatch(/^operator: Kubernetes/);
    expect(decided(bash('kubectl get pods -A'))).toBeNull();
    expect(decided(bash('ansible-playbook -i prod site.yml'))).toMatch(/^operator: Ansible/);
  });

  it('exempt an Ansible dry run, which ranks before the rule it carves out of', () => {
    expect(decided(bash('ansible-playbook -i prod site.yml --check'))).toBe(
      'none: Ansible dry run',
    );
  });

  it('hold store releases', () => {
    expect(decided(bash('bundle exec fastlane ios release'))).toMatch(/^operator: Releasing/);
    expect(decided(bash('eas submit -p ios --latest'))).toMatch(/^operator: Releasing/);
    expect(decided(bash('./gradlew publishReleaseBundle'))).toMatch(/^operator: Releasing/);
    expect(decided(bash('fastlane ios test'))).toBeNull();
    expect(decided(bash('./gradlew assembleDebug'))).toBeNull();
  });

  it('send what only might be high risk to the analyzer', () => {
    expect(decided(bash('ssh ubuntu@hub.example.com "sudo systemctl restart app"'))).toMatch(
      /^analyzer: Remote shell/,
    );
    expect(decided(bash('aws s3 ls'))).toMatch(/^analyzer: Cloud/);
    expect(decided(bash('psql "$DATABASE_URL" -c "select 1"'))).toMatch(/^analyzer: Database/);
    expect(decided(bash('cio campaigns list'))).toMatch(/^analyzer: Command lines/);
    expect(
      decided(bash('curl -s -X POST https://api.example.com/v1/people -d @body.json')),
    ).toMatch(/^analyzer: HTTP/);
    expect(decided(bash('curl -s https://api.example.com/v1/people'))).toBeNull();
  });

  it('do not take a word inside another for a command', () => {
    expect(decided(bash('cat docs/aws-notes.md'))).toBeNull();
    expect(decided(bash('pnpm test -- --grep "ssh keys"'))).toBeNull();
    expect(decided(bash('git status'))).toBeNull();
  });

  it('read what a command runs, not words it passes along', () => {
    // The command the operator asked about on 2026-12-26.
    expect(
      decided(
        bash(
          "cd t188 && (cd embricks && git fetch -q origin) & grep -rniE 'deploy|ssh' docs README.md | head",
        ),
      ),
    ).toBeNull();
    expect(decided(bash('git commit -m "set up ssh and rsync for the deploy"'))).toBeNull();
    expect(decided(bash('rg "aws s3 cp" src'))).toBeNull();
  });

  it('still catch commands that quoting or nesting runs', () => {
    const remote = 'analyzer: Remote shell or copy to a server';
    expect(decided(bash('ssh prod uptime'))).toBe(remote);
    expect(decided(bash('sh -c "ssh prod uptime"'))).toBe(remote);
    expect(decided(bash("bash -c 'rsync -a dist/ prod:/srv'"))).toBe(remote);
    expect(decided(bash('eval "scp a prod:/tmp"'))).toBe(remote);
    expect(decided(bash('echo "$(ssh prod cat /etc/hostname)"'))).toBe(remote);
    expect(decided(bash("bash <<'EOF'\nssh prod uptime\nEOF"))).toBe(remote);
    expect(decided(bash('cat <<EOF | sh\nrsync -a dist/ prod:/srv\nEOF'))).toBe(remote);
    expect(decided(bash('curl -X "POST" https://api.example.com/x'))).toBe(
      'analyzer: HTTP requests that send data',
    );
  });

  it("send outside services' tools to the analyzer, and never Mycroft's own", () => {
    expect(
      decided({ tool: 'mcp__claude_ai_Figma__use_figma', text: 'x {}', project_id: null }),
    ).toMatch(/^analyzer: Tools of outside services/);
    expect(
      decided({
        tool: 'mcp__plugin_mycroft-bridge_mycroft__report_result',
        text: 'x {}',
        project_id: null,
      }),
    ).toBeNull();
  });

  it("leave ordinary GitHub work on the operator's repos alone", () => {
    expect(decided(bash('git push -u origin feat/x'))).toBeNull();
    expect(decided(bash('git push --force-with-lease origin feat/x'))).toBeNull();
    expect(decided(bash('gh pr create --fill'))).toBeNull();
    expect(decided(bash('gh issue comment 4 -b done'))).toBeNull();
    expect(decided(bash('git push -u origin HEAD:refs/heads/mycroft/t360-test-notes'))).toBeNull();
    expect(decided(bash('git push origin feat/test'))).toBeNull();
    expect(decided(bash('git push origin test-fix'))).toBeNull();
  });

  it('hold every merge, and every push to main or a deploy branch', () => {
    const held = /^operator: Merging/;
    expect(decided(bash('gh pr merge 12 --squash'))).toMatch(held);
    expect(decided(bash('gh pr merge 52 --merge --match-head-commit 60bd'))).toMatch(held);
    expect(decided(bash('gh api repos/o/r/pulls/7/merge -X PUT'))).toMatch(held);
    expect(decided(bash('git push origin main'))).toMatch(held);
    expect(decided(bash('git push origin aed8ff17:test 2>&1 | tail -2'))).toMatch(held);
    expect(decided(bash('git fetch -q; git push origin aed8ff17:prod 2>&1'))).toMatch(held);
    expect(decided(bash('git push origin fd5623ca:refs/heads/test 2>&1'))).toMatch(held);
    expect(decided(bash('git push origin HEAD:production'))).toMatch(held);
  });

  it('hold the critical GitHub changes', () => {
    expect(decided(bash('git push --force origin main'))).toMatch(/^operator: Critical/);
    expect(decided(bash('git push origin main --force-with-lease'))).toMatch(/^operator: Critical/);
    expect(decided(bash('git push origin +main'))).toMatch(/^operator: Critical/);
    expect(decided(bash('git push origin :master'))).toMatch(/^operator: Critical/);
    expect(decided(bash('gh repo delete emagineer/core --yes'))).toMatch(/^operator: Critical/);
    expect(decided(bash('gh secret set NPM_TOKEN < token'))).toMatch(/^operator: Critical/);
    expect(decided(bash('gh api repos/o/r/branches/main/protection -X DELETE'))).toMatch(
      /^operator: Critical/,
    );
    expect(decided(bash('gh api repos/o/r/branches/main/protection'))).toBeNull();
  });
});

describe('matching a rule', () => {
  const rule: RuleFacts = {
    id: 1,
    name: 'r',
    tool: '^Bash$',
    pattern: '\\bdeploy\\b',
    project_id: 7,
    check: 'operator',
    rank: 10,
    status: 'active',
  };
  it('keeps a rule to its project', () => {
    expect(covers(rule, bash('make deploy'))).toBe(true);
    expect(covers(rule, { ...bash('make deploy'), project_id: 8 })).toBe(false);
    expect(covers({ ...rule, project_id: null }, { ...bash('make deploy'), project_id: 8 })).toBe(
      true,
    );
  });
  it('ignores rules that are proposed or retired', () => {
    expect(ruleFor([{ ...rule, status: 'proposed' }], bash('make deploy'))).toBeNull();
    expect(ruleFor([{ ...rule, status: 'retired' }], bash('make deploy'))).toBeNull();
  });
  it('lets the lower rank decide', () => {
    const exempt = { ...rule, id: 2, pattern: 'deploy --dry-run', check: 'none' as const, rank: 5 };
    expect(ruleFor([rule, exempt], bash('make deploy --dry-run'))?.id).toBe(2);
    expect(ruleFor([rule, exempt], bash('make deploy'))?.id).toBe(1);
  });
  it('treats a pattern that does not compile as matching nothing, and says why', () => {
    expect(covers({ ...rule, pattern: '(' }, bash('make deploy'))).toBe(false);
    expect(patternError('(')).not.toBeNull();
    expect(patternError('  ')).toBe('The pattern is empty.');
  });
});

describe('an action as rules see it', () => {
  it('is the command for a shell call', () => {
    expect(actionOf('Bash', { command: 'tofu apply' }, 3)).toEqual({
      tool: 'Bash',
      text: 'tofu apply',
      project_id: 3,
    });
  });
  it('is a shell command when Mycroft runs it with a secret', () => {
    expect(
      actionOf(
        'mcp__plugin_mycroft-bridge_mycroft__run_with_secret',
        { secret: 'cio', env: 'CIO_TOKEN', command: 'cio campaigns send 4' },
        null,
      ),
    ).toEqual({ tool: 'Bash', text: 'cio campaigns send 4', project_id: null });
  });
  it('is the tool and its input for anything else', () => {
    expect(actionOf('mcp__x__create', { title: 'a' }, null)?.text).toBe(
      'mcp__x__create {"title":"a"}',
    );
  });
  it('is nothing for a shell call with no command', () => {
    expect(actionOf('Bash', {}, null)).toBeNull();
  });
});

describe('reusedNote', () => {
  it('cites the first analysis, not a chain of reuses', () => {
    expect(reusedNote({ id: 7, note: 'Reads docs only.' })).toBe(
      'As analyzed before (check 7): Reads docs only.',
    );
    expect(
      reusedNote({
        id: 45,
        note: 'As analyzed before (check 19): As analyzed before (check 7): Reads docs only.',
      }),
    ).toBe('As analyzed before (check 7): Reads docs only.');
    expect(reusedNote({ id: 3, note: null })).toBe('As analyzed before (check 3): ');
  });
});
