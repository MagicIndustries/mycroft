// The forms law, run as a test rather than a script nobody wires
// (registry .scratch/ui-form-lint/01).
//
// It ships with the kit because the check's premise is "the kit has an
// equivalent": suggestions are derived from the fields actually installed, so
// they grow as the kit does and cannot drift from it. Running as a test means
// `pnpm test` already gates it — a check that needs wiring into an app-owned
// script is a check that eventually is not wired.
//
// To see what it enforces, and how to answer it honestly when a raw element
// really is right, read formLint.base.ts.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFormElements } from './formLint.js';

/** Walk up from this file to the repo root (the dir holding the lockfile). */
function repoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let up = 0; up < 8; up += 1) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml')) || existsSync(join(dir, 'pnpm-lock.yaml'))) {
      return dir;
    }
    dir = dirname(dir);
  }
  throw new Error('form lint: could not find the repo root from this file');
}

describe('the forms law', () => {
  it('is not broken by any hand-rolled form element', () => {
    const violations = checkFormElements({ root: repoRoot() });
    const report = violations.map((v) => `  ${v.file}:${v.line}\n    ${v.message}`).join('\n');
    expect(violations, `\n${report}\n`).toEqual([]);
  });
});
