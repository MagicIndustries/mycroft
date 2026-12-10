// The form lint's own rules, exercised against a fixture tree.
//
// formLint.test.ts runs the check over THIS app and asserts it is clean,
// which is the gate. It proves nothing about whether the check can see a
// violation — a check that only ever passes is indistinguishable from one
// that does not work. These tests are the other half: each rule, shown
// catching what it is for and letting through what it is not.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkFormElements, stripComments } from './formLint.js';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'form-lint-'));
  // A kit, so the check has something to measure against and can name it.
  for (const field of ['Field', 'TextField', 'SelectField', 'TextareaField']) {
    write(`packages/client/src/form/${field}.tsx`, 'export {};');
  }
  writeFileSync(join(root, 'hodor.lock'), JSON.stringify({ blocks: { ui: { files: {} } } }));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const run = () => checkFormElements({ root });

describe('what it catches', () => {
  it('a raw element, and names the field that covers it', () => {
    write('packages/client/src/Screen.tsx', 'export const S = () => <select />;');
    const [violation] = run();
    expect(violation?.file).toBe('packages/client/src/Screen.tsx');
    expect(violation?.message).toContain('SelectField');
  });

  it('an untyped suppression, with the four kinds spelled out', () => {
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore: it is a filter, not a form\nexport const S = () => <select />;',
    );
    const [violation] = run();
    expect(violation?.message).toContain('untyped suppression');
    expect(violation?.message).toContain('form-lint-ignore(gap)');
  });

  it('a deferred suppression whose ticket does not exist', () => {
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(deferred): .scratch/nope.md\nexport const S = () => <select />;',
    );
    expect(run()[0]?.message).toContain('does not exist');
  });

  it('a deferred suppression whose ticket is RESOLVED — the ratchet', () => {
    // Closing the ticket is what fails the gate, which is the whole point:
    // it forces the code fix instead of letting the blessing outlive the
    // reason for it.
    write('.scratch/x/issues/09.md', 'Type: task\nStatus: resolved — shipped\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(deferred): .scratch/x/issues/09.md\nexport const S = () => <select />;',
    );
    expect(run()[0]?.message).toContain('RESOLVED');
  });

  it('a gap suppression whose ticket is not Type: kit-gap', () => {
    write('.scratch/x/issues/01.md', 'Type: task\nStatus: needs-triage\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(gap): .scratch/x/issues/01.md\nexport const S = () => <select />;',
    );
    expect(run()[0]?.message).toContain('kit-gap');
  });

  it('a wraps suppression outside components/ui/', () => {
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(wraps): TextField\nexport const S = () => <input />;',
    );
    expect(run()[0]?.message).toContain('only legal under components/ui/');
  });

  it('a wraps suppression naming a field that is not installed', () => {
    write(
      'packages/client/src/components/ui/thing.tsx',
      '// form-lint-ignore(wraps): NotAField\nexport const S = () => <input />;',
    );
    expect(run()[0]?.message).toContain('not an installed field');
  });

  it('names the covering field when it REJECTS a suppression too', () => {
    // The author who most needs to be told what the kit has is the one whose
    // suppression was just refused: they have been told no, and "use this"
    // is the other half of that sentence.
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(wraps): SelectField\nexport const S = () => <select />;',
    );
    const [violation] = run();
    expect(violation?.message).toContain('only legal under components/ui/');
    expect(violation?.message).toContain('the kit has SelectField');
  });

  it('names it on a spent deferral, where the fix is the whole point', () => {
    write('.scratch/x/issues/01-done.md', 'Status: resolved\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(deferred): .scratch/x/issues/01-done.md\nexport const S = () => <select />;',
    );
    const [violation] = run();
    expect(violation?.message).toContain('RESOLVED');
    expect(violation?.message).toContain('the kit has SelectField');
  });

  it('a custom suppression citing no ADR', () => {
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(custom): we like it this way\nexport const S = () => <input />;',
    );
    expect(run()[0]?.message).toContain('must cite an ADR');
  });

  it('custom or gap in a file that performs a write', () => {
    // No author judgement needed: if the file calls a mutation, "this isn't
    // data entry" is false by construction.
    write('.scratch/x/issues/01.md', 'Type: kit-gap\nStatus: needs-triage\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(gap): .scratch/x/issues/01.md\n' +
        'export const S = () => { const m = useMutation(); return <input />; };',
    );
    expect(run()[0]?.message).toContain('performs a write');
  });

  it('a raw element wearing the kit tokens, which cannot be suppressed at all', () => {
    write('.scratch/x/issues/01.md', 'Type: kit-gap\nStatus: needs-triage\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(gap): .scratch/x/issues/01.md\n' +
        'export const S = () => <input className={fieldControlClass} />;',
    );
    expect(run()[0]?.message).toContain('impersonating a field');
  });
});

describe('what it lets through', () => {
  it('a valid deferred suppression', () => {
    write('.scratch/x/issues/09.md', 'Type: task\nStatus: needs-triage\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(deferred): .scratch/x/issues/09.md\nexport const S = () => <select />;',
    );
    expect(run()).toEqual([]);
  });

  it('a valid gap suppression', () => {
    write('.scratch/x/issues/01.md', 'Type: kit-gap\nStatus: needs-triage\n');
    write(
      'packages/client/src/Screen.tsx',
      '// form-lint-ignore(gap): .scratch/x/issues/01.md\nexport const S = () => <select />;',
    );
    expect(run()).toEqual([]);
  });

  it('a valid wraps suppression under components/ui/', () => {
    write(
      'packages/client/src/components/ui/input.tsx',
      '// form-lint-ignore(wraps): TextField\nexport const S = () => <input />;',
    );
    expect(run()).toEqual([]);
  });

  it('the words in a COMMENT, which is where this used to fire wrongly', () => {
    // Twice in one repo, both times while writing a comment explaining why
    // the element is NOT there — and the reported line pointed at prose.
    write(
      'packages/client/src/Screen.tsx',
      '// Not a <form>. It never submitted; the <select> below is gone too.\n' +
        '/* Nor a <textarea>. */\nexport const S = () => <div />;',
    );
    expect(run()).toEqual([]);
  });

  it('a surface with no kit installed', () => {
    // The public marketing SPA case: it hand-rolls because it has nothing
    // else to reach for, and measuring it says only that the check does not
    // know what it is looking at.
    write('packages/site/src/Contact.tsx', 'export const S = () => <input />;');
    expect(run()).toEqual([]);
  });

  it('a file a block installed', () => {
    // SchemaForm renders a <form> because that is its job.
    writeFileSync(
      join(root, 'hodor.lock'),
      JSON.stringify({
        blocks: { ui: { files: { 'packages/client/src/ui/SchemaForm.base.tsx': 'x' } } },
      }),
    );
    write('packages/client/src/ui/SchemaForm.base.tsx', 'export const S = () => <form />;');
    expect(run()).toEqual([]);
  });

  it('a test harness', () => {
    write('packages/client/src/Screen.test.tsx', 'it("x", () => render(<input />));');
    expect(run()).toEqual([]);
  });
});

describe('stripComments', () => {
  it('keeps line numbers true, so the report points at code', () => {
    const stripped = stripComments('const a = 1;\n// <select>\nconst b = <input />;');
    expect(stripped.split('\n')).toHaveLength(3);
    expect(stripped.split('\n')[1]).not.toContain('select');
    expect(stripped.split('\n')[2]).toContain('input');
  });

  it('does not mistake a // inside a string for a comment', () => {
    const stripped = stripComments("const url = 'https://x.dev'; const el = <select />;");
    expect(stripped).toContain('select');
  });
});
