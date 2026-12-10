// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import { Button } from '../components/ui/button.js';
import { cn } from '../lib/utils.js';

export interface FormActionsProps {
  submitLabel?: string;
  /** Renders a Cancel button before Submit when given. */
  onCancel?: () => void;
  /** In-flight: disables Submit and swaps its label. Pass form.submitting. */
  submitting?: boolean;
  /**
   * The id of the `<form>` this row submits. Set it — together with the same
   * id on `<HodorForm id="…" hideActions>` — to place the action row outside
   * the form element: in a surface's own footer, a dialog's footer, a toolbar.
   * Omit it when the row sits inside the form, which is the usual case.
   */
  formId?: string;
  className?: string;
  /** Extra content, rendered before Cancel and Submit (e.g. a delete button). */
  children?: ReactNode;
}

/**
 * The form kit's action row, on its own so it does not have to live inside
 * the form element. HodorForm renders it for you; render it directly when the
 * buttons belong to a surface that owns the footer:
 *
 *   <HodorForm form={form} id="scoring" hideActions>…fields…</HodorForm>
 *   …elsewhere…
 *   <FormActions formId="scoring" submitting={form.submitting} />
 */
export function FormActionsBase({
  submitLabel = 'Save',
  onCancel,
  submitting,
  formId,
  className,
  children,
}: FormActionsProps) {
  return (
    <div className={cn('flex items-center justify-end gap-2', className)}>
      {children}
      {onCancel ? (
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
      <Button type="submit" disabled={submitting} {...(formId ? { form: formId } : {})}>
        {submitting ? 'Saving…' : submitLabel}
      </Button>
    </div>
  );
}
