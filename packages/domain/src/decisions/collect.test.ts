import { describe, expect, it } from 'vitest';
import {
  fresh,
  frontMatter,
  notesFolderName,
  notSaidBefore,
  quoted,
  quotedContext,
  readAdr,
  readNote,
  versionOf,
} from './collect.js';

describe('a notes file', () => {
  const note = `---
name: check-ci-after-pushing
description: "After pushing, look at the run's result"
metadata:
  type: feedback
---

Look at the CI run after every push.

**Why:** red runs read as broken work.
`;
  it('is read as a standing instruction with its description as the title', () => {
    expect(readNote(note, 'notes/check-ci.md')).toMatchObject({
      title: "After pushing, look at the run's result",
      kind: 'instruction',
      source: 'notes/check-ci.md',
    });
    expect(readNote(note, 'x')?.decision).toContain('**Why:** red runs');
  });
  it('is a preference when it is about the person and a requirement when about the work', () => {
    expect(readNote(note.replace('feedback', 'user'), 'x')?.kind).toBe('preference');
    expect(readNote(note.replace('feedback', 'project'), 'x')?.kind).toBe('product');
  });
  it('is left out when it is a pointer, an index or has no type', () => {
    expect(readNote(note.replace('feedback', 'reference'), 'x')).toBeNull();
    expect(readNote('- [Title](file.md) — hook\n', 'MEMORY.md')).toBeNull();
    expect(readNote('---\nname: a\ntype: feedback\n---\n', 'x')).toBeNull();
  });
  it('reads front matter whatever it is nested under', () => {
    expect(frontMatter(note).fields).toMatchObject({
      name: 'check-ci-after-pushing',
      type: 'feedback',
    });
  });
});

describe('a decision record', () => {
  const adr = `# ADR-0001: PostgreSQL is the default

## Status

Accepted

## Context

MySQL was in use.

## Decision

New projects use PostgreSQL.

## Consequences

Two dialects to test.
`;
  it('gives its heading, what was decided and what forced it', () => {
    expect(readAdr(adr, 'docs/adr/0001.md')).toEqual({
      title: 'ADR-0001: PostgreSQL is the default',
      kind: 'architecture',
      decision: 'New projects use PostgreSQL.',
      context: 'Status in the file: Accepted\nMySQL was in use.',
      source: 'docs/adr/0001.md',
    });
  });
  it('is kept whole when it has no Decision section, and dropped with no heading', () => {
    expect(readAdr('# Use pnpm\n\nWe use pnpm.\n', 'x')?.decision).toBe('We use pnpm.');
    expect(readAdr('no heading here', 'x')).toBeNull();
  });
});

describe('what is new to the register', () => {
  const item = (source: string, title: string) => ({
    source,
    title,
    kind: 'rule' as const,
    decision: 'd',
    context: null,
  });
  it('leaves out what is already there and what is found twice', () => {
    const found = [item('a.md', 'One'), item('a.md', 'Two'), item('a.md', 'Two')];
    expect(fresh(found, [{ source: 'a.md', title: 'One' }]).map((f) => f.title)).toEqual(['Two']);
  });
  it('takes the same title from another file as a different record', () => {
    expect(fresh([item('b.md', 'One')], [{ source: 'a.md', title: 'One' }])).toHaveLength(1);
  });
});

describe("where a folder's notes are kept", () => {
  it('is the path with slashes and dots turned to dashes', () => {
    expect(notesFolderName('/Users/t/.mycroft/workspaces/t5/mycroft')).toBe(
      '-Users-t--mycroft-workspaces-t5-mycroft',
    );
  });
});

describe('rules read out of prose files', () => {
  const rule = (title: string, quote: string) => ({
    title,
    kind: 'rule' as const,
    decision: 'd',
    context: quotedContext(quote, 'aaaaaaaa'),
    source: 'AGENTS.md',
  });
  it('are not taken again from a second file that says the same words', () => {
    const claude = '# Rules\n- **Never hand-edit** `hodor.lock`, `.hodor/`, or `migrations/`.\n';
    const kept = notSaidBefore(
      [
        rule('No hand edits', 'Never hand-edit hodor.lock, .hodor/, or migrations/.'),
        rule('Skills folder', 'Your agent skills directory carries the recurring work.'),
      ],
      [claude],
      [],
    );
    expect(kept.map((r) => r.title)).toEqual(['Skills folder']);
  });
  it('are not taken again when their quote overlaps one already collected', () => {
    const kept = notSaidBefore(
      [rule('A', 'every write takes an Actor'), rule('B', 'forms are never hand-rolled')],
      [],
      ['Writes go through repositories only, and every write takes an Actor.'],
    );
    expect(kept.map((r) => r.title)).toEqual(['B']);
  });
  it('carry the words they rest on and the version of the file', () => {
    expect(quoted(quotedContext('never edit a base file', '0a1b2c3d'))).toEqual({
      quote: 'never edit a base file',
      version: '0a1b2c3d',
    });
    expect(quoted('What forced it.')).toBeNull();
  });
  it('mark a file so that a change to it shows', () => {
    expect(versionOf('abc')).toBe(versionOf('abc'));
    expect(versionOf('abc')).not.toBe(versionOf('abd'));
    expect(versionOf('abc')).toMatch(/^[0-9a-f]{8}$/);
  });
});
