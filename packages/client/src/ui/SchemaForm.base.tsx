// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import type { z } from 'zod';
import { cn } from '../lib/utils.js';
import { Button } from '../components/ui/button.js';
import { slugSource } from '../form/formEngine.js';
import {
  useHodorForm,
  type CheckResult,
  type FieldBinding,
  type HodorFormApi,
} from '../form/useHodorForm.js';
import { errorSummary, fieldErrors as serverFieldErrors } from './formErrors.js';
import { fieldsFromSchema, type Field } from './fields.js';
import { renderSchemaField } from './renderSchemaField.js';

export interface SchemaFormProps<Value> {
  schema: z.ZodType;
  /** Called with the collected draft; the contract edge revalidates, so the cast is safe. */
  onSubmit: (value: Value) => void;
  /** Seed the draft to edit an existing row (omitted fields start empty = create). */
  defaultValues?: Partial<Value>;
  submitting?: boolean;
  error?: boolean;
  /** The failed mutation's error — zod issues render under their fields. */
  serverError?: unknown;
  submitLabel?: string;
  /** Fields to leave out (e.g. a password handled separately). */
  omit?: string[];
  /** Live checks by field name (the checks route, wired by generated code). */
  checks?: Partial<Record<string, (value: unknown) => Promise<CheckResult>>>;
  /**
   * Help text by field name — the hint under a control, wired to it with
   * `aria-describedby` by the field itself. Keyed like `checks` and
   * `overrides`, and strictly optional: a field with no entry renders no help
   * chrome, exactly as before.
   *
   * The kit's fields have always accepted `help`; until 0.31.0 a schema-driven
   * form had no way to reach it, so an app wanting a hint on one field had to
   * write an `overrides` entry re-implementing that field, or patch this file.
   */
  help?: Record<string, string>;
  /**
   * The noun for the automatic submit toasts ("User saved"). Generated
   * screens pass their model name; omit for a generic "Saved".
   */
  entity?: string;
  /** Set false to suppress the automatic submit toasts. Default: on. */
  toast?: boolean;
  /** Extra controls rendered after the schema fields, inside the form —
   * e.g. media_link fields (ImageLinkField / AttachmentsField), which have
   * no schema field to derive from. */
  children?: ReactNode;
  /**
   * Something to render UNDER a field's control, per field: (field, form) =>
   * node, or null for nothing. The field keeps its own renderer and chrome —
   * this adds beside it rather than replacing it, which is what `overrides`
   * is for. The motivating case is a claims suggestion chip ("the excerpt
   * agent suggests …  Use"), whose Use writes into the field through
   * `form.bind(field.name).onChange`. Return null for a field with nothing
   * to add; a form that passes nothing renders exactly as before.
   */
  afterField?: (
    field: Field,
    // biome-ignore lint/suspicious/noExplicitAny: callers know their own form's value type
    form: HodorFormApi<any>,
  ) => ReactNode;
  /** Replace a field's renderer entirely: (binding, form) => node. */
  overrides?: Record<
    string,
    // biome-ignore lint/suspicious/noExplicitAny: override authors know their field's type
    (binding: FieldBinding<any>, form: HodorFormApi<any>) => ReactNode
  >;
  /** Field names that should escape the form's default `max-w-xl` column
   *  and use the full available width — for an overridden field that
   *  needs real room (e.g. an embedded page-builder editor). Every other
   *  field stays in the normal readable column even though the form
   *  itself widens to fit the listed field(s) (separate from AdminShell's
   *  own content-pane width — a wide pane with a capped form inside it is
   *  still capped). */
  fullWidthFields?: string[];
  /** Default: off. Hides the trailing submit button — for a form whose
   *  own overridden field provides its own save affordance elsewhere
   *  (e.g. a toolbar inside the field itself) and doesn't want a second,
   *  competing one. `form.submit()` (exposed via the `overrides` callback's
   *  second argument) still works to trigger the same submit — this only
   *  hides the button, not the ability to submit. The error banner still
   *  renders on a real error, so a failure from that other trigger isn't
   *  silently swallowed just because the button's gone. */
  hideSubmit?: boolean;
}

/**
 * A form built straight from a Zod schema — one hodor field per schema
 * field (the kit; docs: forms), so what you fill matches what the contract
 * validates. Name smarts: `slug` renders SlugField (following title/name),
 * `password` renders PasswordField, long-text names render textareas.
 * Diverge per field with `overrides`, or per app by editing this pair.
 */
export function SchemaFormBase<Value>({
  schema,
  onSubmit,
  defaultValues,
  submitting,
  error,
  serverError,
  submitLabel = 'Save',
  omit = [],
  checks,
  help,
  entity,
  toast,
  children,
  overrides = {},
  afterField,
  fullWidthFields = [],
  hideSubmit = false,
}: SchemaFormProps<Value>) {
  const fields = fieldsFromSchema(schema).filter((field) => !omit.includes(field.name));
  const names = fields.map((field) => field.name);
  const source = slugSource(names);

  /**
   * A nullable field starts at `null`, not absent. `.nullable()` accepts
   * null and rejects `undefined` (that would be `.optional()`), so a
   * nullable field the user never touches used to fail validation on
   * submit — "expected string, received undefined" — and the form could
   * not be submitted at all without filling in every optional-looking box.
   * Seeding the draft is the fix rather than coercing at submit: the value
   * the schema sees is then the same one the control is bound to, whether
   * the user touched it or not. A caller's own `defaultValues` still wins.
   */
  const nullSeed: Record<string, unknown> = {};
  for (const field of fields) if (field.nullable) nullSeed[field.name] = null;
  const defaults = { ...nullSeed, ...(defaultValues as Record<string, unknown> | undefined) };

  const form = useHodorForm<Record<string, unknown>>({
    schema: schema as z.ZodType<Record<string, unknown>>,
    defaults,
    onSubmit: (value) => onSubmit(value as Value),
    ...(serverError !== undefined ? { serverError } : {}),
    ...(checks ? { checks } : {}),
    ...(entity !== undefined ? { entity } : {}),
    ...(toast !== undefined ? { toast } : {}),
  });

  const control = (field: Field): ReactNode => {
    const override = overrides[field.name];
    if (override) return override(form.bind(field.name), form);
    return renderSchemaField(field, form, {
      checks,
      slugSource: source,
      ...(help?.[field.name] !== undefined ? { help: help[field.name] } : {}),
    });
  };

  const bannerText =
    error && Object.keys(serverFieldErrors(serverError)).length === 0
      ? errorSummary(serverError)
      : null;

  return (
    <form
      className={cn('grid gap-5', fullWidthFields.length > 0 ? 'w-full' : 'max-w-xl')}
      onSubmit={form.submit}
      noValidate
    >
      {fields.map((field) => (
        <div
          key={field.name}
          className={fullWidthFields.includes(field.name) ? 'w-full' : 'max-w-xl'}
        >
          {control(field)}
          {afterField ? afterField(field, form) : null}
        </div>
      ))}
      {children}
      {/* Sticky, not just trailing-in-flow: a fullWidthFields form (e.g. an
          embedded page-builder editor, ~75vh tall) can push a plain
          trailing button far below the fold — sticky keeps it reachable
          regardless of how tall any one field ends up. Resolves against
          the nearest scrolling ancestor (typically AdminShell's own
          content pane); the background keeps content scrolling underneath
          from showing through — spans exactly the form's own width
          (whatever that is, narrow or fullWidthFields-wide), no wider. */}
      {!hideSubmit || bannerText ? (
        <div className="sticky bottom-0 border-t border-border bg-background py-4">
          {!hideSubmit ? (
            <Button type="submit" disabled={submitting || form.submitting}>
              {submitLabel}
            </Button>
          ) : null}
          {bannerText ? <p className="mt-2 text-sm text-field-error">{bannerText}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
