// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// The forms law, enforced where the kit lives.
//
// > Forms are never hand-rolled: use SchemaForm, or useHodorForm plus the
// > field kit. A raw <form>/<input>/<textarea>/<select> loses validation
// > timing, server-error mapping, and live checks.
//
// This ships WITH the kit on purpose. The check's whole premise is "the kit
// has an equivalent", so its suggestions are derived from the fields actually
// installed rather than a list to keep in sync — add a field, and the check
// starts recommending it. An app without the ui block gets no check, which is
// correct: it has no kit to be measured against.
//
// ## Why the escape hatch is typed
//
// The original app-local version accepted `// form-lint-ignore: <free text>`.
// Measured against 39 real suppressions, free text turned out to do worse
// than fail to constrain — it supplied cover. One reason,
// "generic UI primitive, not form-specific", was copied verbatim from a
// legitimate use onto a hand-rolled <select> that SelectField already covered.
// A valid suppression became the template for an invalid one, and the gate
// stayed green.
//
// The four kinds below are each checkable against the filesystem, which is
// exactly what a linter cannot do and this can:
//
//   form-lint-ignore(deferred): <path to an UNRESOLVED ticket>
//   form-lint-ignore(gap):      <path to a ticket with Type: kit-gap>
//   form-lint-ignore(wraps):    <FieldName>     (only under components/ui/)
//   form-lint-ignore(custom):   <ADR id>
//
// `deferred` is a ratchet: resolve the ticket and the gate fails until the
// code is fixed. `gap` is the growth path — it says the kit cannot do this
// yet, and makes the kit's own shortfalls countable instead of scattering
// them through comments that read like excuses. In the audited corpus three
// of nine discretionary suppressions were authors correctly concluding the
// kit fell short, with no vocabulary to say so.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export interface FormLintViolation {
  file: string;
  line: number;
  message: string;
}

export interface FormLintOptions {
  /** Repo root. Everything else is resolved from here. */
  root: string;
  /**
   * Skip files a block installed. Default: true, read from `hodor.lock`.
   *
   * This is the scope rule, and it is not a convenience. The law governs what
   * an APP hand-rolls; the blocks' own files are where the kit is
   * IMPLEMENTED — `SchemaForm` renders a `<form>` because that is its job,
   * the shadcn primitives wrap real inputs, and page-builder's ContactForm
   * brick is a form on purpose. Measuring those produces a wall of noise
   * that teaches everyone to ignore the check, which is worse than not
   * having one.
   *
   * The lock is the honest source: it lists exactly which paths came from a
   * block. A file an app has taken over still counts as the block's until
   * the app removes it from the lock, which is the same rule `hodor update`
   * uses.
   */
  skipBlockFiles?: boolean;
  /**
   * Directories to walk, relative to root. Default: the `src` of every
   * package the KIT IS INSTALLED IN, derived from where the ui block's files
   * landed.
   *
   * Same principle the ticket states for whole apps — "an app without the ui
   * block gets no check, which is correct: it has no kit to be measured
   * against" — applied per surface, because a workspace can hold both. A
   * public marketing SPA with no kit installed hand-rolls its contact form
   * because it has nothing else to reach for; reporting that says only that
   * the check does not know what it is looking at.
   *
   * Pass explicit dirs to widen it — e.g. an app that installs the kit into
   * a second surface without recording it in the lock.
   */
  dirs?: string[];
}

const RAW = /<(form|input|textarea|select)\b/g;

/** Element → the kit field that covers it, and why it is not a compromise. */
const COVERS: Record<string, { field: string; why: string }> = {
  form: {
    field: 'SchemaForm',
    why: 'or HodorForm — validation timing, server-error mapping, live checks',
  },
  input: {
    field: 'TextField',
    why: 'and CheckboxField / RadioField / NumberField / DateField for the other input types',
  },
  textarea: { field: 'TextareaField', why: 'rows, mono, and the same chrome as every other field' },
  select: { field: 'SelectField', why: 'native select on plain value/onChange, no form required' },
};

/**
 * Strip comments before matching.
 *
 * The check greps source text, so it fires on the words inside comments —
 * which happened twice in one repo, both times while writing a comment
 * explaining why the element is NOT there. Both were harmless to fix and both
 * cost a debugging cycle, because the reported line pointed at prose.
 *
 * Newlines are preserved so line numbers stay true.
 */
export function stripCommentsBase(source: string): string {
  let out = '';
  let i = 0;
  let state: 'code' | 'line' | 'block' | 'string' = 'code';
  let quote = '';
  while (i < source.length) {
    const two = source.slice(i, i + 2);
    const ch = source[i] as string;
    if (state === 'code') {
      if (two === '//') {
        state = 'line';
        out += '  ';
        i += 2;
        continue;
      }
      if (two === '/*') {
        state = 'block';
        out += '  ';
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        state = 'string';
        quote = ch;
      }
      out += ch;
    } else if (state === 'line') {
      if (ch === '\n') {
        state = 'code';
        out += ch;
        i += 1;
        continue;
      }
      out += ' ';
    } else if (state === 'block') {
      if (two === '*/') {
        state = 'code';
        out += '  ';
        i += 2;
        continue;
      }
      out += ch === '\n' ? '\n' : ' ';
    } else {
      // Inside a string: copy through, honouring escapes, so a quote in a
      // comment cannot desync the scanner.
      if (ch === '\\') {
        out += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (ch === quote) state = 'code';
      out += ch;
    }
    i += 1;
  }
  return out;
}

/** Every `<Name>` exported by the installed kit, for deriving suggestions. */
function installedFields(root: string): Set<string> {
  const dir = join(root, 'packages/client/src/form');
  if (!existsSync(dir)) return new Set();
  return new Set(
    readdirSync(dir)
      .filter((f) => f.endsWith('.tsx') && !f.includes('.base.') && !f.includes('.test.'))
      .map((f) => f.replace('.tsx', '')),
  );
}

/** Every path installed by a block, from hodor.lock. */
function blockFiles(root: string): Set<string> {
  const lockPath = join(root, 'hodor.lock');
  if (!existsSync(lockPath)) return new Set();
  try {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as {
      blocks?: Record<string, { files?: Record<string, string> }>;
    };
    const blocks = lock.blocks ?? {};
    return new Set(Object.values(blocks).flatMap((block) => Object.keys(block.files ?? {})));
  } catch {
    // A malformed lock is not this check's problem to report, but it must not
    // silently widen the scan to every block file either.
    return new Set();
  }
}

function ticketStatus(root: string, path: string): { exists: boolean; text: string } {
  const full = join(root, path);
  if (!existsSync(full)) return { exists: false, text: '' };
  return { exists: true, text: readFileSync(full, 'utf8') };
}

/** A file that performs a write cannot claim "this isn't data entry". */
function performsWrite(code: string): boolean {
  return /\.mutate\(|useMutation\b|\.mutateAsync\(/.test(code);
}

/** A raw element wearing the kit's own tokens is impersonating a field. */
function wearsKitTokens(line: string): boolean {
  return /fieldControlClass|--field-/.test(line);
}

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.hodor') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.tsx') && !entry.endsWith('.gen.tsx')) out.push(full);
  }
}

export function checkFormElementsBase({
  root,
  dirs,
  skipBlockFiles = true,
}: FormLintOptions): FormLintViolation[] {
  const fields = installedFields(root);
  const blockOwned = skipBlockFiles ? blockFiles(root) : new Set<string>();
  const roots = dirs ?? defaultDirs(root);
  const files: string[] = [];
  for (const dir of roots) {
    const full = join(root, dir);
    if (existsSync(full)) walk(full, files);
  }

  const violations: FormLintViolation[] = [];
  for (const file of files) {
    const rel = relative(root, file).split(sep).join('/');
    // The kit's own fields ARE the raw elements — that is what they are for.
    if (blockOwned.has(rel)) continue;
    // Tests hand-roll controls to drive them; a harness is not a screen.
    if (/\.test\.tsx?$/.test(rel)) continue;
    const raw = readFileSync(file, 'utf8');
    const code = stripCommentsBase(raw);
    const rawLines = raw.split('\n');
    const codeLines = code.split('\n');

    codeLines.forEach((codeLine, index) => {
      RAW.lastIndex = 0;
      const match = RAW.exec(codeLine);
      if (!match) return;
      const element = match[1] as keyof typeof COVERS;
      const lineNo = index + 1;
      const suppression = findSuppression(rawLines, index);
      const suggest = () => {
        const cover = COVERS[element];
        if (!cover) return '';
        return fields.has(cover.field)
          ? ` — the kit has ${cover.field} (${cover.why})`
          : ` — the kit has no cover for this; file a ticket and use form-lint-ignore(gap)`;
      };

      if (wearsKitTokens(codeLine)) {
        violations.push({
          file: rel,
          line: lineNo,
          message:
            `raw <${element}> carrying the kit's own tokens is impersonating a field ` +
            `and cannot be suppressed${suggest()}`,
        });
        return;
      }

      if (!suppression) {
        violations.push({ file: rel, line: lineNo, message: `raw <${element}>${suggest()}` });
        return;
      }

      if (suppression.kind === null) {
        violations.push({
          file: rel,
          line: lineNo,
          message:
            `untyped suppression: // form-lint-ignore: ${suppression.payload}\n` +
            `    use one of:\n` +
            `      form-lint-ignore(deferred): <path to an unresolved ticket>\n` +
            `      form-lint-ignore(gap): <path to a ticket with Type: kit-gap>\n` +
            `      form-lint-ignore(wraps): <FieldName>   (only under components/ui/)\n` +
            `      form-lint-ignore(custom): <ADR id>${suggest()}`,
        });
        return;
      }

      const problem = verify(suppression, { root, rel, code, fields });
      // The suggestion rides on a REJECTED suppression too. The author who
      // most needs to be told what the kit has is the one who has just been
      // told no: "use this instead" is the other half of that sentence, and
      // most of the cost in the incident that produced this check was not
      // knowing the component existed.
      if (problem) violations.push({ file: rel, line: lineNo, message: `${problem}${suggest()}` });
    });
  }
  return violations.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

/**
 * The surfaces the kit is installed in — the only ones this law can speak to.
 *
 * Derived from the presence of the field kit itself (`src/form/Field.tsx`)
 * rather than from a package name, so a second admin surface is measured the
 * moment the kit is installed into it, and never before.
 */
function defaultDirs(root: string): string[] {
  const packages = join(root, 'packages');
  if (!existsSync(packages)) {
    return existsSync(join(root, 'src/form/Field.tsx')) ? ['src'] : [];
  }
  return readdirSync(packages)
    .filter((pkg) => existsSync(join(packages, pkg, 'src/form/Field.tsx')))
    .map((pkg) => `packages/${pkg}/src`)
    .sort();
}

interface Suppression {
  kind: 'deferred' | 'gap' | 'wraps' | 'custom' | null;
  payload: string;
}

/** Same line, or the line above — both read naturally at a JSX element. */
function findSuppression(lines: string[], index: number): Suppression | undefined {
  for (const candidate of [lines[index], lines[index - 1]]) {
    if (!candidate) continue;
    const typed = /form-lint-ignore\((deferred|gap|wraps|custom)\):\s*(.+?)\s*(?:\*\/|$)/.exec(
      candidate,
    );
    if (typed) return { kind: typed[1] as Suppression['kind'], payload: typed[2] as string };
    const untyped = /form-lint-ignore:\s*(.+?)\s*(?:\*\/|$)/.exec(candidate);
    if (untyped) return { kind: null, payload: untyped[1] as string };
  }
  return undefined;
}

function verify(
  suppression: Suppression,
  context: { root: string; rel: string; code: string; fields: Set<string> },
): string | null {
  const { root, rel, code, fields } = context;
  const { kind, payload } = suppression;

  // Two rules that need no author judgement.
  if ((kind === 'custom' || kind === 'gap') && performsWrite(code)) {
    return `form-lint-ignore(${kind}) is invalid in a file that performs a write — "this isn't data entry" is false by construction here`;
  }

  if (kind === 'deferred') {
    const ticket = ticketStatus(root, payload);
    if (!ticket.exists)
      return `form-lint-ignore(deferred) cites a ticket that does not exist: ${payload}`;
    if (/^Status:\s*resolved/im.test(ticket.text)) {
      return `form-lint-ignore(deferred) cites a RESOLVED ticket (${payload}) — the deferral is over, so fix the code`;
    }
    return null;
  }

  if (kind === 'gap') {
    const ticket = ticketStatus(root, payload);
    if (!ticket.exists)
      return `form-lint-ignore(gap) cites a ticket that does not exist: ${payload}`;
    if (!/^Type:\s*kit-gap/im.test(ticket.text)) {
      return `form-lint-ignore(gap) cites ${payload}, which is not \`Type: kit-gap\` — a gap suppression is a request for the kit to grow, and that is the ticket type that gets counted`;
    }
    return null;
  }

  if (kind === 'wraps') {
    if (!rel.includes('/components/ui/')) {
      return `form-lint-ignore(wraps) is only legal under components/ui/ — elsewhere it means "I rebuilt a field", which is what this check is for`;
    }
    if (!fields.has(payload)) {
      return `form-lint-ignore(wraps) names ${payload}, which is not an installed field (packages/client/src/form/${payload}.tsx)`;
    }
    return null;
  }

  // custom
  if (!/^ADR-\d+/i.test(payload)) {
    return `form-lint-ignore(custom) must cite an ADR (e.g. ADR-0014), not free text: ${payload}`;
  }
  const docs = join(root, 'docs');
  const cited = existsSync(docs) && findAdr(docs, payload.toUpperCase());
  if (!cited)
    return `form-lint-ignore(custom) cites ${payload}, which no file under docs/ mentions`;
  return null;
}

function findAdr(dir: string, id: string): boolean {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (findAdr(full, id)) return true;
    } else if (
      entry.toUpperCase().includes(id) ||
      readFileSync(full, 'utf8').toUpperCase().includes(id)
    ) {
      return true;
    }
  }
  return false;
}
