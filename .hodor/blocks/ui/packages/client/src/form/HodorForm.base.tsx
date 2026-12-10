// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import { cn } from '../lib/utils.js';
import { FormActions } from './FormActions.js';
import { FormErrorBanner } from './FormErrorBanner.js';
import type { HodorFormApi } from './useHodorForm.js';

export interface HodorFormProps {
  // biome-ignore lint/suspicious/noExplicitAny: the element wrapper is shape-agnostic; useHodorForm carries the types
  form: HodorFormApi<any>;
  children: ReactNode;
  submitLabel?: string;
  onCancel?: () => void;
  /** Extra content in the action row (e.g. a delete button). */
  actions?: ReactNode;
  /**
   * Set on the rendered `<form>`. Lets a submit button live outside the form
   * element and still submit it — `<FormActions formId="…" />`, or plain
   * `<button type="submit" form="…">`.
   */
  id?: string;
  /** Merged over the default `grid gap-5`, which is a default, not a decree. */
  className?: string;
  /**
   * Default: off. Renders no action row at all — no Submit, no Cancel, no
   * `actions` slot — for a form nested in a surface that owns its own footer.
   * The form element, the fields and the error banner still render, and
   * `form.submit` still works, so the surface can drive the same submit from
   * wherever its button lives (`<FormActions formId>` renders the kit's own
   * row there rather than making the surface rebuild it).
   *
   * The banner deliberately survives this flag, for the same reason it
   * survives SchemaForm's `hideSubmit`: a submit triggered from elsewhere must
   * not fail silently just because the button is gone.
   */
  hideActions?: boolean;
}

/**
 * The form element every hodor form renders: fields inside, the action row
 * and the server-error banner handled once. Field-level server issues show
 * at their fields; the banner carries whatever is left.
 *
 * Every part it draws can be turned off — `hideActions` for the row — and the
 * parts are exported on their own (`FormActions`, `FormErrorBanner`) so a
 * surface built from regions can place them itself instead of hand-rolling a
 * `<form>`.
 */
export function HodorFormBase({
  form,
  children,
  submitLabel = 'Save',
  onCancel,
  actions,
  id,
  className,
  hideActions = false,
}: HodorFormProps) {
  return (
    <form
      {...(id ? { id } : {})}
      className={cn('grid gap-5', className)}
      onSubmit={form.submit}
      noValidate
    >
      {children}
      <FormErrorBanner serverError={form.serverError} />
      {hideActions ? null : (
        <FormActions
          submitLabel={submitLabel}
          submitting={form.submitting}
          {...(onCancel ? { onCancel } : {})}
        >
          {actions}
        </FormActions>
      )}
    </form>
  );
}
