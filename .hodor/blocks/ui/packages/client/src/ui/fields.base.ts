// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { z } from 'zod';
import { jsonShapeOf, unwrapNullable, type JsonProp } from './schemaJson.js';

export type FieldInput =
  | 'text'
  | 'email'
  | 'number'
  | 'decimal'
  | 'switch'
  | 'select'
  | 'date'
  | 'json';

export interface Field {
  name: string;
  label: string;
  input: FieldInput;
  required: boolean;
  /**
   * The schema accepts `null` here. Drives two things the control cannot
   * work out for itself: it is never `required` (a value is not one of the
   * things the schema demands), and a control that empties out submits
   * `null` rather than `''` — an empty string in a column that means NULL
   * is the difference between "not set" and "set to nothing".
   */
  nullable?: boolean;
  options?: string[];
  min?: number;
  max?: number;
}

/** 'roleId' → 'Role Id', 'email' → 'Email'. */
function humanize(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * z.toJSONSchema (unrepresentable: 'any') renders a bare z.unknown()/z.any()
 * property as `{}` — no type, format, or enum keyword at all. That's the
 * signature a `json`-kind model field's generic base zod (z.unknown(),
 * substitution law — see fields.ts / generator/fields.ts's zodFor) leaves
 * behind, and it's how the json-kind textarea control gets picked over the
 * plain-text fallback.
 */
function isUnknownProp(prop: JsonProp): boolean {
  return Object.keys(prop).length === 0;
}

function fieldFrom(name: string, raw: JsonProp, listedRequired: boolean): Field {
  // A nullable property is still in JSON Schema's `required` list — the key
  // must be present, its value may be null — so asking the list alone marks
  // every nullable field required and leaves the admin unable to submit the
  // form honestly. Nullable wins.
  const [prop, nullable] = unwrapNullable(raw);
  const required = listedRequired && !nullable;
  const base = { name, label: humanize(name), required, ...(nullable ? { nullable } : {}) };
  if (prop.enum) return { ...base, input: 'select', options: prop.enum };
  if (prop.type === 'boolean') return { ...base, input: 'switch' };
  if (prop.type === 'integer' || prop.type === 'number') {
    return { ...base, input: 'number', min: prop.minimum, max: prop.maximum };
  }
  // A decimal is a STRING in the schema on purpose — `numeric` exists instead
  // of `real` so a money amount does not pick up an IEEE-754 error — so there
  // is no `type: 'number'` to key off, and it used to fall through to a plain
  // text box. The generator marks it (`z.string().meta({ format: 'decimal' })`)
  // so the form can give it numeric affordances without converting it
  // (.scratch/record-view/issues/04).
  if (prop.format === 'decimal') return { ...base, input: 'decimal' };
  if (prop.format === 'date-time' || prop.format === 'date') return { ...base, input: 'date' };
  if (isUnknownProp(prop)) return { ...base, input: 'json' };
  return {
    ...base,
    input: prop.format === 'email' ? 'email' : 'text',
    min: prop.minLength,
    max: prop.maxLength,
  };
}

/**
 * Derives form field descriptors from a Zod object schema — the same
 * z.toJSONSchema path core's OpenAPI generator walks, so what the form
 * renders and what the contract validates cannot drift. SchemaForm consumes
 * these; pass a *.CreateSchema (or any object schema) straight from the
 * shared package.
 */
export function fieldsFromSchemaBase(schema: z.ZodType): Field[] {
  const json = jsonShapeOf(schema, 'input');
  if (!json.properties) return [];
  const required = new Set(json.required ?? []);
  return Object.entries(json.properties).map(([name, prop]) =>
    fieldFrom(name, prop, required.has(name)),
  );
}
