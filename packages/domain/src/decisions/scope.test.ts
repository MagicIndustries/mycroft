import { describe, expect, it } from 'vitest';
import { applies, narrower, startingScope, wider } from './scope.js';

// core (2) and the app (3) sit under the platform (1); mailhat (9) stands alone.
const top = (project: number) => (project === 2 || project === 3 ? 1 : project);
const inCore = { thread_id: 40, project_id: 2, lineage: [2, 1] };

describe('where a decision starts', () => {
  it('keeps a rule, preference, instruction or assumption to its thread', () => {
    for (const kind of ['rule', 'preference', 'instruction', 'assumption'] as const)
      expect(startingScope(kind, true)).toBe('thread');
  });
  it('puts a decision about how a project is built at its project', () => {
    expect(startingScope('architecture', true)).toBe('project');
    expect(startingScope('product', true)).toBe('project');
  });
  it('has nothing narrower than the project without a thread', () => {
    expect(startingScope('rule', false)).toBe('project');
  });
});

describe('widening', () => {
  it('goes one step at a time and stops at always', () => {
    expect(wider('thread')).toBe('project');
    expect(wider('project')).toBe('area');
    expect(wider('area')).toBe('always');
    expect(wider('always')).toBeNull();
  });
  it('holds a decision to the narrower of what was asked and where it starts', () => {
    expect(narrower('always', 'thread')).toBe('thread');
    expect(narrower('thread', 'project')).toBe('thread');
  });
});

describe('whether a decision applies somewhere', () => {
  it('keeps a thread decision to its thread', () => {
    const rule = { scope: 'thread' as const, thread_id: 40, project_id: 2 };
    expect(applies(rule, inCore, top)).toBe(true);
    expect(applies(rule, { ...inCore, thread_id: 41 }, top)).toBe(false);
  });
  it('holds a project decision in that project and those under it, not beside it', () => {
    expect(applies({ scope: 'project', thread_id: 40, project_id: 2 }, inCore, top)).toBe(true);
    expect(applies({ scope: 'project', thread_id: null, project_id: 1 }, inCore, top)).toBe(true);
    expect(applies({ scope: 'project', thread_id: null, project_id: 3 }, inCore, top)).toBe(false);
  });
  it('holds an area decision across the projects under one top-level project', () => {
    const area = { scope: 'area' as const, thread_id: null, project_id: 3 };
    expect(applies(area, inCore, top)).toBe(true);
    expect(applies(area, { thread_id: 1, project_id: 9, lineage: [9] }, top)).toBe(false);
  });
  it('holds an always decision everywhere', () => {
    const always = { scope: 'always' as const, thread_id: 40, project_id: 2 };
    expect(applies(always, { thread_id: 1, project_id: 9, lineage: [9] }, top)).toBe(true);
    expect(applies(always, { thread_id: null, project_id: null, lineage: [] }, top)).toBe(true);
  });
  it('treats one recorded for no project as for everything, unless kept to a thread', () => {
    expect(applies({ scope: 'project', thread_id: null, project_id: null }, inCore, top)).toBe(
      true,
    );
    expect(applies({ scope: 'thread', thread_id: 7, project_id: null }, inCore, top)).toBe(false);
  });
});
