import { describe, expect, it } from 'vitest';
import {
  hookRules,
  type Part,
  partsAtStart,
  partsOnRequest,
  sessionRules,
  startText,
} from './assemble.js';
import { PLATFORM_RULE } from './platformRule.js';

let next = 1;
const part = (over: Partial<Part>): Part => ({
  id: next++,
  name: 'p',
  title: 'P',
  kind: 'rule',
  layer: 'instance',
  scope: null,
  project_id: null,
  summary: null,
  body: 'text',
  version: 1,
  ...over,
});

const parts = [
  part({ name: 'core-context', layer: 'project', project_id: 7 }),
  part({ name: 'other-project', layer: 'project', project_id: 8 }),
  part({ name: 'hodor-constitution', layer: 'repoType', scope: 'hodor' }),
  part({ name: 'unity-rules', layer: 'repoType', scope: 'unity' }),
  part({ name: 'emagineer-house', layer: 'organisation', scope: 'Emagineer' }),
  part({ name: 'magic-house', layer: 'organisation', scope: 'Magic Industries' }),
  part({ name: 'all-agents', layer: 'instance' }),
  part({ name: 'reviewer', layer: 'role', scope: 'reviewer' }),
  part({
    name: 'add-model',
    kind: 'skill',
    layer: 'repoType',
    scope: 'hodor',
    summary: 'Add a model',
  }),
];
const session = { organisation: 'emagineer', repoTypes: ['hodor', 'node'], project_id: 7 };

describe('partsAtStart', () => {
  it('gives the widest rules first and the project last, and nothing from elsewhere', () => {
    expect(partsAtStart(parts, session).map((p) => p.name)).toEqual([
      'all-agents',
      'emagineer-house',
      'add-model',
      'hodor-constitution',
      'core-context',
    ]);
  });
  it('gives a session with no project only the instance rules', () => {
    const bare = { organisation: null, repoTypes: [], project_id: null };
    expect(partsAtStart(parts, bare).map((p) => p.name)).toEqual(['all-agents']);
  });
});

describe('partsOnRequest', () => {
  it('adds role parts, and still nothing from another project or organisation', () => {
    const names = partsOnRequest(parts, session).map((p) => p.name);
    expect(names).toContain('reviewer');
    expect(names).not.toContain('other-project');
    expect(names).not.toContain('magic-house');
    expect(names).not.toContain('unity-rules');
  });
});

describe('startText', () => {
  it('is empty when there is nothing to give', () => {
    expect(startText([])).toBe('');
  });
  it('gives rules in full and lists skills by name', () => {
    const text = startText(partsAtStart(parts, session));
    expect(text).toContain('<part name="hodor-constitution" version="1"');
    expect(text).toContain('- add-model (skill): Add a model');
    expect(text).not.toContain('<part name="add-model"');
  });
});

describe("the operator's standing rule in a session's rules", () => {
  it('is there for a session with no project and no parts', () => {
    expect(sessionRules([])).toBe(PLATFORM_RULE);
  });
  it("comes before a project's own parts", () => {
    const text = sessionRules(partsAtStart(parts, session));
    expect(text.startsWith(PLATFORM_RULE)).toBe(true);
    expect(text).toContain('<part name="core-context"');
  });
  it('is still given in full when the rest is too long for a hook', () => {
    const long = sessionRules([part({ body: 'x'.repeat(20_000) })]);
    expect(hookRules(long)).toContain(PLATFORM_RULE);
    expect(hookRules(long)).toContain('list_parts');
    expect(hookRules(long).length).toBeLessThan(8_000);
  });
});
