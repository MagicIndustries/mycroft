// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';

export interface FormSectionProps {
  /** The micro-caps section title (the hub's form-section-title tier). */
  title: string;
  /** Rule under the title (form-section-title--ruled). */
  ruled?: boolean;
  /**
   * Keep the section heading in the accessibility tree, stop drawing it —
   * for a surface whose own chrome already names the group. Same rule as a
   * field's `hideLabel`: hidden, never removed.
   */
  hideTitle?: boolean;
  children: ReactNode;
}

/**
 * The hub's section tier, tokenized: micro-caps mono heading with the
 * accent tick, grouping a run of fields. Stack sections inside HodorForm:
 *
 *   <FormSection title="Content" ruled>…fields…</FormSection>
 */
export function FormSectionBase({ title, ruled, hideTitle, children }: FormSectionProps) {
  return (
    <section className="grid gap-4">
      <h3
        className={
          hideTitle
            ? 'sr-only'
            : `flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-field-help ${
                ruled ? 'border-b border-field-border pb-2' : ''
              }`
        }
      >
        <span aria-hidden="true" className="inline-block h-[11px] w-1 rounded-sm bg-primary" />
        {title}
      </h3>
      {children}
    </section>
  );
}
