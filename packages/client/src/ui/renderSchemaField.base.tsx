// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import { DateField } from '../form/DateField.js';
import { JsonField } from '../form/JsonField.js';
import { NumberField } from '../form/NumberField.js';
import { DecimalField } from '../form/DecimalField.js';
import { PasswordField } from '../form/PasswordField.js';
import { SelectField } from '../form/SelectField.js';
import { SlugField } from '../form/SlugField.js';
import { SwitchField } from '../form/SwitchField.js';
import { TextField } from '../form/TextField.js';
import { TextareaField } from '../form/TextareaField.js';
import { isLongTextName } from '../form/formEngine.js';
import type { CheckResult, HodorFormApi } from '../form/useHodorForm.js';
import type { Field } from './fields.js';

export interface RenderSchemaFieldOptions {
  checks?: Partial<Record<string, (value: unknown) => Promise<CheckResult>>>;
  /** The field name (if any) a SlugField should offer to derive a slug from. */
  slugSource?: string | undefined;
  /**
   * This field's help text, already resolved — a string, not a map, because
   * this renders ONE field. SchemaForm holds the `Record<string, string>` and
   * looks up the entry before calling; a caller rendering fields itself (the
   * page-builder's properties panel) passes whatever that field's help is.
   */
  help?: string | undefined;
}

/**
 * The per-field-type control dispatch SchemaForm.base.tsx uses — extracted
 * so it's reusable outside a <SchemaForm> too. The motivating case: an
 * embedded editor (page-builder's Puck instance) that wants to render a
 * filtered subset of the SAME schema fields, bound to the SAME form, in
 * its own properties panel instead of the form's own column — one source
 * of truth for field rendering, more than one place it can appear.
 */
export function renderSchemaFieldBase(
  field: Field,
  // biome-ignore lint/suspicious/noExplicitAny: caller knows its own form's value type
  form: HodorFormApi<any>,
  { checks, slugSource, help }: RenderSchemaFieldOptions = {},
): ReactNode {
  const bound = form.bind(field.name);
  /**
   * What a string-valued control submits when the user empties it. A
   * nullable field means NULL, not the empty string — those are different
   * facts about a column, and only one of them is what an admin means by
   * clearing a box. A non-nullable field keeps sending `''` so the schema
   * reports the missing value in the usual way, rather than a type error
   * about null.
   */
  const onChangeText = (raw: string): void =>
    bound.onChange(field.nullable && raw === '' ? null : raw);
  // Every branch spreads this, including the switch — see below. A chrome
  // prop added here must reach every field kind or it reaches none usefully,
  // which is the failure this object exists to prevent.
  const common = {
    label: field.label,
    required: field.required,
    error: bound.error,
    ...(help !== undefined ? { help } : {}),
  };
  if (field.name === 'slug') {
    return (
      <SlugField
        {...common}
        value={String(bound.value ?? '')}
        onChange={onChangeText}
        onBlur={bound.onBlur}
        {...(slugSource ? { suggestFrom: String(form.value(slugSource) ?? '') } : {})}
        {...(checks?.[field.name] ? { check: form.check(field.name) } : {})}
      />
    );
  }
  if (field.input === 'text' && /password/i.test(field.name)) {
    return (
      <PasswordField
        {...common}
        value={String(bound.value ?? '')}
        onChange={onChangeText}
        onBlur={bound.onBlur}
      />
    );
  }
  if (field.input === 'switch') {
    return (
      // Spreads `common` like every other branch. It used to name its four
      // props explicitly, which meant anything added to `common` silently
      // reached every field kind EXCEPT this one — help was the second prop
      // to fall in that hole. There was never a reason for it:
      // SwitchFieldProps extends FieldChromeContract, so it already accepts
      // help, required, disabled, className and classNames.
      <SwitchField {...common} checked={Boolean(bound.value)} onChange={bound.onChange} />
    );
  }
  if (field.input === 'select') {
    return (
      <SelectField
        {...common}
        value={String(bound.value ?? '')}
        onChange={onChangeText}
        options={field.options ?? []}
        placeholder="Choose…"
        {...(field.nullable ? { clearable: true } : {})}
      />
    );
  }
  if (field.input === 'number') {
    return (
      <NumberField
        {...common}
        value={typeof bound.value === 'number' ? bound.value : null}
        onChange={bound.onChange}
        onBlur={bound.onBlur}
        {...(field.min !== undefined ? { min: field.min } : {})}
        {...(field.max !== undefined ? { max: field.max } : {})}
      />
    );
  }
  if (field.input === 'decimal') {
    return (
      <DecimalField
        {...common}
        value={typeof bound.value === 'string' ? bound.value : null}
        onChange={bound.onChange}
        onBlur={bound.onBlur}
        step={0.01}
      />
    );
  }
  if (field.input === 'date') {
    return (
      <DateField
        {...common}
        mode="datetime"
        value={bound.value instanceof Date ? bound.value : null}
        onChange={bound.onChange}
        onBlur={bound.onBlur}
      />
    );
  }
  if (field.input === 'json') {
    return (
      <JsonField {...common} value={bound.value} onChange={bound.onChange} onBlur={bound.onBlur} />
    );
  }
  if (isLongTextName(field.name)) {
    return (
      <TextareaField
        {...common}
        value={String(bound.value ?? '')}
        onChange={onChangeText}
        onBlur={bound.onBlur}
      />
    );
  }
  return (
    <TextField
      {...common}
      type={field.input === 'email' ? 'email' : 'text'}
      value={String(bound.value ?? '')}
      onChange={onChangeText}
      onBlur={bound.onBlur}
      {...(field.max !== undefined ? { maxLength: field.max } : {})}
    />
  );
}
