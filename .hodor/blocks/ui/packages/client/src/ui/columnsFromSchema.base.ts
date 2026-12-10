// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { z } from 'zod';
import type { Column } from './DataTable.js';
import { jsonShapeOf, unwrapNullable, type JsonProp } from './schemaJson.js';

/** Long-text fields never make useful cells. */
const LONG_TEXT = /(body|content|description|excerpt|summary|notes|html|markdown)$/i;
/** Secrets must never render, even truncated. */
const SECRET = /(password|secret|hash|token)/i;
/** First present wins as the display column (the generator's heuristic). */
const DISPLAY_NAMES = ['name', 'title', 'label', 'slug', 'email'];
/** Handled elsewhere: ids by the ID column, deletedAt by rowClassName. */
const HIDDEN = new Set(['id', 'auditUser_id', 'deletedAt']);

function humanize(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Dates now arrive carrying `format: 'date-time'` — `jsonShapeOf` stamps it
 * back on, because `z.date()`/`z.coerce.date()` have no JSON Schema
 * representation of their own and used to render as a bare `{}`. The `…At`
 * naming convention stays as a fallback: an app's own hand-written schema
 * can still hold an untyped `…At` field that only its name identifies.
 */
function isDate(name: string, prop: JsonProp): boolean {
  if (prop.format === 'date-time' || prop.format === 'date') return true;
  return prop.type === undefined && prop.enum === undefined && /At$/.test(name);
}

function cellFor<Row>(name: string, raw: JsonProp): Column<Row> {
  const key = name as keyof Row & string;
  // A nullable column is still that column: `.nullable()` wraps the real
  // shape in an `anyOf`, and reading the wrapper instead of the shape is
  // what rendered a nullable boolean as a raw `true`/`false` beside a
  // non-nullable one showing ✓/—.
  const [prop] = unwrapNullable(raw);
  if (isDate(name, prop)) {
    return {
      key,
      header: humanize(name),
      render: (row) => {
        const value = row[key];
        return value == null ? '—' : new Date(value as string).toLocaleDateString();
      },
    };
  }
  if (prop.type === 'boolean') {
    return { key, header: humanize(name), render: (row) => (row[key] ? '✓' : '—') };
  }
  return { key, header: humanize(name) };
}

/**
 * Derives sensible list columns from a Zod object schema at RUNTIME — the
 * same z.toJSONSchema walk fieldsFromSchema uses, so columns track the
 * contract instead of a generate-time snapshot. Rules mirror the
 * generator's smart defaults: `id` first, then the display field
 * (name/title/label/slug/email), then short scalar fields in declaration
 * order up to `max`, with createdAt/updatedAt (date-rendered) last.
 * Long-text, secret, ref (`*_id`), and deletedAt fields never surface.
 * Sortable flags follow the generated sort grammar: id, the display
 * field, createdAt, updatedAt.
 *
 * Pass the row schema (`PostSchema`), spread extra hand columns after:
 * `[...columnsFromSchema(PostSchema), { key: 'status', … }]`.
 */
export function columnsFromSchemaBase<Row>(
  schema: z.ZodType,
  options: { max?: number } = {},
): Column<Row>[] {
  const max = options.max ?? 7;
  const json = jsonShapeOf(schema, 'output');
  const props = json.properties ?? {};
  const names = Object.keys(props);

  const display = DISPLAY_NAMES.find((name) => names.includes(name) && !HIDDEN.has(name));
  // The audit pair is pulled out and appended last; everything else keeps
  // declaration order. This used to exclude *every* date from the middle,
  // which was aimed at these two and caught each `…At` field with them —
  // and missed a date not named that way (`expiry`), which then showed a raw
  // value instead of a formatted one. Now the two named columns move and no
  // other date is treated as special.
  const audit = ['createdAt', 'updatedAt'].filter((name) => names.includes(name));
  const middle = names.filter((name) => {
    if (HIDDEN.has(name) || name === display || audit.includes(name)) return false;
    if (LONG_TEXT.test(name) || SECRET.test(name) || name.endsWith('_id')) return false;
    return props[name] !== undefined;
  });

  const columns: Column<Row>[] = [];
  if (names.includes('id')) {
    columns.push({ key: 'id' as keyof Row & string, header: 'ID', sortable: true });
  }
  if (display) {
    const col = cellFor<Row>(display, props[display] as JsonProp);
    columns.push({ ...col, sortable: true });
  }
  const room = Math.max(0, max - columns.length - audit.length);
  for (const name of middle.slice(0, room)) {
    columns.push(cellFor<Row>(name, props[name] as JsonProp));
  }
  for (const name of audit) {
    const col = cellFor<Row>(name, props[name] as JsonProp);
    columns.push({
      ...col,
      header: name === 'createdAt' ? 'Created' : 'Updated',
      sortable: true,
    });
  }
  return columns;
}
