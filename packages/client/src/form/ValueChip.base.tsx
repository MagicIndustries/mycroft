// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';

/**
 * The hub's read-only value tier: a loud mono chip on the accent surface —
 * ids, keys, computed values that belong in a form but aren't editable.
 */
export function ValueChipBase({ children }: { children: ReactNode }) {
  return (
    <code className="inline-block rounded-md bg-accent px-2 py-1 font-mono text-xs font-semibold text-accent-foreground">
      {children}
    </code>
  );
}
