import { describe, expect, it } from 'vitest';
import { draftsFromKit, frontMatter, settle } from './kit.js';

const origin = { repo: 'emagineer-core', prefix: 'core', from: 'styx' };
const skill =
  '---\nname: grilling\ndescription: "Grill the user about a plan."\n---\n\n# Grilling\n';

describe('frontMatter', () => {
  it('reads the name and description, with or without quotes', () => {
    expect(frontMatter(skill)).toEqual({
      name: 'grilling',
      description: 'Grill the user about a plan.',
    });
    expect(frontMatter('# no front matter')).toEqual({});
  });
});

describe('draftsFromKit', () => {
  const drafts = draftsFromKit(
    [
      { path: 'CLAUDE.md', text: '# rules' },
      { path: 'CONTEXT.md', text: '# domain' },
      { path: 'CONSTITUTION.md', text: '# ten requirements' },
      { path: 'docs/agents/issue-tracker.md', text: '# Issue tracker\nhow' },
      { path: '.claude/skills/grilling/SKILL.md', text: skill, extras: 2, shared: true },
      { path: '.claude/skills/start-app/SKILL.md', text: '---\nname: start-app\n---' },
      { path: '.claude/skills/hodor-add-model/SKILL.md', text: '---\nname: hodor-add-model\n---' },
      { path: '.claude/agents/reviewer.md', text: '---\ndescription: Reviews\n---' },
      { path: '.claude/rules/core/NAMING.md', text: '# Naming' },
      { path: '.claude/settings.json', text: '{}' },
    ],
    origin,
  );
  const named = (name: string) => drafts.find((d) => d.name === name);

  it('makes the repo own its rules, notes, docs, agents and rule files', () => {
    expect(named('core-rules')).toMatchObject({ kind: 'rule', layer: 'project', ofProject: true });
    expect(named('core-context')).toMatchObject({ kind: 'notes', layer: 'project' });
    expect(named('core-doc-issue-tracker')).toMatchObject({
      kind: 'reference',
      summary: 'Issue tracker',
    });
    expect(named('core-agent-reviewer')).toMatchObject({ kind: 'agent', summary: 'Reviews' });
    expect(named('core-rule-core-naming')).toMatchObject({ kind: 'reference', layer: 'project' });
  });
  it('gives the constitution and framework skills to the type of repo', () => {
    expect(named('hodor-constitution')).toMatchObject({ layer: 'repoType', scope: 'hodor' });
    expect(named('hodor-add-model')).toMatchObject({
      kind: 'skill',
      layer: 'repoType',
      scope: 'hodor',
    });
  });
  it('gives other skills to every session and says what it left behind', () => {
    const part = named('grilling');
    expect(part).toMatchObject({
      kind: 'skill',
      layer: 'instance',
      summary: 'Grill the user about a plan.',
    });
    expect(part?.source).toContain('its 2 other files were not taken');
  });
  it('keeps a skill held in the repo itself as that project’s', () => {
    expect(named('start-app')).toMatchObject({ kind: 'skill', layer: 'project', ofProject: true });
  });
  it('leaves out files that are not instructions', () => {
    expect(drafts).toHaveLength(9);
  });
});

describe('settle', () => {
  const [draft] = draftsFromKit(
    [{ path: '.claude/skills/grilling/SKILL.md', text: skill }],
    origin,
  );
  it('keeps a new part as drafted', () => {
    expect(settle(draft!, new Map(), origin)).toBe(draft);
  });
  it('does not take the same text twice', () => {
    expect(settle(draft!, new Map([['grilling', `${skill}\n`]]), origin)).toBe('held');
  });
  it('keeps a differing copy as the repo’s own', () => {
    expect(settle(draft!, new Map([['grilling', 'other text']]), origin)).toMatchObject({
      name: 'core-grilling',
      layer: 'project',
      ofProject: true,
    });
  });
});
