// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
/** Server-error → per-field messages, pure so the mapping is tested without a DOM. */

interface ZodishIssue {
  path?: Array<string | number>;
  message?: string;
}

/**
 * ts-rest surfaces a zod body-validation reject as an error whose `.body`
 * carries `{ bodyErrors: { issues: [{ path, message }] } }`; domain errors
 * carry `{ error: { message } }`. Returns field → message for the former
 * (first issue per field wins) — an empty map means "not a field problem".
 */
export function fieldErrorsBase(error: unknown): Record<string, string> {
  const body = (error as { body?: unknown } | null)?.body as
    | { bodyErrors?: { issues?: ZodishIssue[] } }
    | undefined;
  const issues = body?.bodyErrors?.issues ?? [];
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const field = String(issue.path?.[0] ?? '');
    if (field !== '' && !(field in out)) out[field] = issue.message ?? 'Invalid value';
  }
  return out;
}

/** The human summary for the banner: a domain message, or a field rollcall. */
export function errorSummaryBase(error: unknown): string {
  const body = (error as { body?: unknown } | null)?.body as
    | { error?: { message?: string } }
    | undefined;
  if (body?.error?.message) return body.error.message;
  const fields = Object.keys(fieldErrorsBase(error));
  if (fields.length > 0) return `Check the highlighted field${fields.length > 1 ? 's' : ''}.`;
  return 'Save failed.';
}
