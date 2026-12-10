// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { errorSummary, fieldErrors } from '../ui/formErrors.js';

export interface FormErrorBannerProps {
  /**
   * The failed submit's error. Field-level issues render at their own fields,
   * so this carries only what is left over — and renders nothing when every
   * issue found a field.
   */
  serverError?: unknown;
  className?: string;
}

/**
 * The leftover-server-error line, on its own so a surface that composes its
 * own form chrome still reports failures the same way. HodorForm renders it
 * for you; reach for this directly only when you are placing the regions
 * yourself.
 */
export function FormErrorBannerBase({ serverError, className }: FormErrorBannerProps) {
  const text =
    serverError !== undefined &&
    serverError !== null &&
    Object.keys(fieldErrors(serverError)).length === 0
      ? errorSummary(serverError)
      : null;
  if (!text) return null;
  return <p className={cn('text-sm text-field-error', className)}>{text}</p>;
}
