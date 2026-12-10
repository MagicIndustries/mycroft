// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
/** Pure value glue for the field kit — tested without a DOM. */

/** 'My Probe Post: Hello!' → 'my-probe-post-hello' (SlugField's default). */
export function slugifyBase(source: string): string {
  return source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** input[type=number] → number | null (empty/invalid stay null, never NaN). */
export function numberFromInputBase(raw: string): number | null {
  if (raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Date → the value attribute for date / datetime-local inputs (local time). */
export function toDateInputBase(value: Date | null, mode: 'date' | 'datetime'): string {
  if (!value || Number.isNaN(value.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  if (mode === 'date') return date;
  return `${date}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

/** date / datetime-local input value → Date | null. */
export function fromDateInputBase(raw: string): Date | null {
  if (raw === '') return null;
  const value = new Date(raw);
  return Number.isNaN(value.getTime()) ? null : value;
}

/** A json-kind field's value → the textarea's pretty-printed text. */
export function jsonTextFromValueBase(value: unknown): string {
  if (value === undefined || value === null) return '';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return '';
  }
}

export type JsonParseResult = { ok: true; value: unknown } | { ok: false };

/**
 * JsonField's textarea text → a parsed value. Blank text is a valid "no
 * value" (ok: true, value: undefined), not a parse failure — the field
 * isn't forced to hold `{}`/`null` just because it's empty.
 */
export function valueFromJsonTextBase(raw: string): JsonParseResult {
  if (raw.trim() === '') return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

/** Options normalize: 'draft' | { value, label } both render. */
export interface SelectOption {
  value: string;
  label: string;
}
export function normalizeOptionsBase(
  options: ReadonlyArray<string | SelectOption>,
): SelectOption[] {
  return options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
}
