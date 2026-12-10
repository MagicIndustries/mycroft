// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

/**
 * One JSON Schema walk, shared by everything in the kit that reads a Zod
 * schema's shape — `fieldsFromSchema` (which control) and
 * `columnsFromSchema` (which cell). They used to walk it separately and
 * disagree about the answers, which is how a date ended up rendering as a
 * raw-JSON textarea in a form and as a date in the list beside it.
 */

export interface JsonProp {
  /** A list only for zod >= 4.6's bare nullable, `['boolean', 'null']`; unwrapNullable folds it. */
  type?: string | string[];
  format?: string;
  enum?: string[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  /** `.nullable()` renders as `[the real shape, { type: 'null' }]`. */
  anyOf?: JsonProp[];
}

export interface JsonSchemaShape {
  properties?: Record<string, JsonProp>;
  required?: string[];
}

/**
 * `z.date()` / `z.coerce.date()` have no JSON Schema representation, so
 * under `unrepresentable: 'any'` they render as the empty object `{}` —
 * indistinguishable from `z.unknown()`. That is not a corner case: it is
 * every date field in every generated form, and it meant the
 * `format === 'date-time'` branch this kit has always carried could never
 * once have fired. zod's own `override` hook lets us stamp the format back
 * on as the walk passes the node, so one walk still answers everything and
 * no caller has to guess a date from its name.
 */
function stampDateFormat(ctx: { zodSchema: unknown; jsonSchema: { format?: string } }): void {
  // Structural, not zod's own ctx type: zod's JSONSchema is wider than the
  // slice this kit reads (its `enum` admits numbers and null), so naming
  // JsonProp here makes the callback un-assignable to the overload.
  const def = (ctx.zodSchema as { _zod?: { def?: { type?: string } } } | undefined)?._zod?.def;
  if (def?.type === 'date') ctx.jsonSchema.format = 'date-time';
}

/**
 * The schema as JSON Schema properties + its required list. `io` is the
 * caller's: a form reads what it must SEND ('input'), a table reads what it
 * has RECEIVED ('output').
 */
export function jsonShapeOfBase(schema: z.ZodType, io: 'input' | 'output'): JsonSchemaShape {
  return z.toJSONSchema(schema, {
    unrepresentable: 'any',
    io,
    override: stampDateFormat,
  }) as JsonSchemaShape;
}

/**
 * A nullable property → `[the real shape, true]`; anything else → itself
 * and `false`. Unwrapping here is what lets every branch downstream keep
 * reading a property's `type`/`format`/`enum` off the top level as it
 * always has — a nullable date is a date, a nullable enum is an enum.
 *
 * zod writes `.nullable()` two ways, in both io directions:
 * - `{ anyOf: [X, { type: 'null' }] }`, always before 4.6, and from 4.6
 *   whenever X carries anything beyond its type (a maxLength, an enum);
 * - `{ type: ['boolean', 'null'] }`, from 4.6 for a bare type
 *   (ui-nullable-fields/issues/02).
 */
export function unwrapNullableBase(prop: JsonProp): [JsonProp, boolean] {
  if (Array.isArray(prop.type)) {
    const types = prop.type.filter((type) => type !== 'null');
    if (types.length !== 1 || types.length === prop.type.length) return [prop, false];
    return [{ ...prop, type: types[0] }, true];
  }
  const members = prop.anyOf;
  if (!members || members.length !== 2) return [prop, false];
  const nullIndex = members.findIndex((member) => member.type === 'null');
  if (nullIndex === -1) return [prop, false];
  return [members[1 - nullIndex] as JsonProp, true];
}
