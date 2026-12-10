import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { fieldsFromSchema } from './fields.js';
import { unwrapNullable } from './schemaJson.js';

describe('fieldsFromSchema', () => {
  it('maps Zod types to input kinds and humanizes labels', () => {
    const schema = z.object({
      email: z.email(),
      roleId: z.number().int(),
      isLocked: z.boolean(),
      title: z.string().min(1).max(120),
    });
    const byName = Object.fromEntries(fieldsFromSchema(schema).map((f) => [f.name, f]));
    expect(byName['email']).toMatchObject({ input: 'email', label: 'Email' });
    expect(byName['roleId']).toMatchObject({ input: 'number', label: 'Role Id' });
    expect(byName['isLocked']).toMatchObject({ input: 'switch', label: 'Is Locked' });
    expect(byName['title']).toMatchObject({ input: 'text', min: 1, max: 120 });
  });

  it('turns enums into selects with their options', () => {
    const schema = z.object({ status: z.enum(['open', 'closed']) });
    expect(fieldsFromSchema(schema)[0]).toMatchObject({
      input: 'select',
      options: ['open', 'closed'],
    });
  });

  it('reflects required vs optional from the schema', () => {
    const schema = z.object({ name: z.string(), nickname: z.string().optional() });
    const byName = Object.fromEntries(fieldsFromSchema(schema).map((f) => [f.name, f]));
    expect(byName['name']!.required).toBe(true);
    expect(byName['nickname']!.required).toBe(false);
  });

  it('is empty for a non-object schema', () => {
    expect(fieldsFromSchema(z.string())).toEqual([]);
  });

  it('maps z.unknown() (a json-kind model field) to the json input', () => {
    const schema = z.object({ meta: z.unknown() });
    expect(fieldsFromSchema(schema)[0]).toMatchObject({ input: 'json', label: 'Meta' });
  });

  it('does not misclassify a plain unconstrained string as json', () => {
    const schema = z.object({ note: z.string() });
    expect(fieldsFromSchema(schema)[0]).toMatchObject({ input: 'text' });
  });
});

describe('fieldsFromSchema — dates', () => {
  // z.date()/z.coerce.date() have no JSON Schema representation, so under
  // `unrepresentable: 'any'` they arrive as a bare `{}` — the same signature
  // as z.unknown(). Every date in every generated form rendered as the
  // json-kind raw-JSON textarea, and the `format: 'date-time'` branch this
  // file has always carried had never once fired. jsonShapeOf stamps the
  // format back on as zod walks the node.
  it('renders a date as a date picker, not a raw-JSON textarea', () => {
    const schema = z.object({ publishedAt: z.coerce.date(), plain: z.date() });
    const byName = Object.fromEntries(fieldsFromSchema(schema).map((f) => [f.name, f]));
    expect(byName['publishedAt']).toMatchObject({ input: 'date' });
    expect(byName['plain']).toMatchObject({ input: 'date' });
  });

  it('still calls a genuinely unknown value json', () => {
    expect(fieldsFromSchema(z.object({ meta: z.unknown() }))[0]).toMatchObject({ input: 'json' });
  });
});

describe('fieldsFromSchema — nullable', () => {
  // zod renders `.nullable()` as `anyOf: [the real shape, { type: 'null' }]`,
  // so every branch that reads `type`/`format`/`enum` off the top level
  // missed, and every nullable field fell through to the plain-text
  // fallback. One unwrap ahead of the dispatch fixes the lot.
  const cases: Array<[string, z.ZodType, string]> = [
    ['date', z.coerce.date().nullable(), 'date'],
    ['number', z.number().int().nullable(), 'number'],
    ['boolean', z.boolean().nullable(), 'switch'],
    ['enum', z.enum(['draft', 'published']).nullable(), 'select'],
    ['string', z.string().nullable(), 'text'],
    ['unknown', z.unknown().nullable(), 'json'],
  ];

  it.each(cases)('a nullable %s keeps its own control', (_kind, type, input) => {
    const [field] = fieldsFromSchema(z.object({ f: type }));
    expect(field).toMatchObject({ input, nullable: true });
  });

  it('carries the constraints through the unwrap', () => {
    const [field] = fieldsFromSchema(z.object({ f: z.string().min(2).max(9).nullable() }));
    expect(field).toMatchObject({ input: 'text', min: 2, max: 9 });
    const [num] = fieldsFromSchema(z.object({ f: z.number().min(1).max(4).nullable() }));
    expect(num).toMatchObject({ input: 'number', min: 1, max: 4 });
    const [choice] = fieldsFromSchema(z.object({ f: z.enum(['a', 'b']).nullable() }));
    expect(choice).toMatchObject({ input: 'select', options: ['a', 'b'] });
  });

  // A nullable property IS in JSON Schema's `required` list — the key must be
  // present, its value may be null. Reading that list alone marked every
  // nullable field required, so the form demanded a value the schema was
  // happy to leave empty.
  it('is never required, however the schema lists it', () => {
    const schema = z.object({ a: z.string(), b: z.string().nullable(), c: z.string().optional() });
    const byName = Object.fromEntries(fieldsFromSchema(schema).map((f) => [f.name, f]));
    expect(byName['a']!.required).toBe(true);
    expect(byName['b']!.required).toBe(false);
    expect(byName['c']!.required).toBe(false);
  });

  it('leaves a non-nullable field unmarked', () => {
    const [field] = fieldsFromSchema(z.object({ f: z.string() }));
    expect(field!.nullable).toBeUndefined();
  });
});

// zod writes `.nullable()` two ways; both must read as the same field
// whichever zod the app resolved (ui-nullable-fields/issues/02).
describe('unwrapNullable — both zod shapes', () => {
  it('reads the anyOf form (zod < 4.6, and constrained types after)', () => {
    expect(unwrapNullable({ anyOf: [{ type: 'string', maxLength: 5 }, { type: 'null' }] })).toEqual(
      [{ type: 'string', maxLength: 5 }, true],
    );
  });

  it('reads the type-list form (zod >= 4.6 for a bare type)', () => {
    expect(unwrapNullable({ type: ['boolean', 'null'] })).toEqual([{ type: 'boolean' }, true]);
  });

  it('leaves a non-nullable property, and a multi-type list, alone', () => {
    expect(unwrapNullable({ type: 'string' })).toEqual([{ type: 'string' }, false]);
    expect(unwrapNullable({ type: ['string', 'number'] })).toEqual([
      { type: ['string', 'number'] },
      false,
    ]);
  });
});
