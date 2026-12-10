// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';

export interface AccessDeniedProps {
  /** The capability the screen needs. Named when known, because the reader
   *  is often the person who can grant it or the person who has to ask. */
  cap?: string;
  /** Overrides the default sentence — for a screen whose refusal needs its
   *  own words ("This client hasn't enabled billing"). */
  message?: string;
  className?: string;
}

/**
 * What a refusal looks like: the system working, not a fault.
 *
 * Deliberately has NO retry affordance. Retrying an authorization refusal is
 * cargo-culting — nothing about pressing the button again changes the
 * answer — and offering one implies the failure might be transient, which is
 * the exact wrong inference. The failure state with a retry stays where it
 * belongs, on faults.
 *
 * Shared so a guarded route and a refused request say the same words. Two
 * phrasings for one condition is its own small confusion, and the pairing is
 * why this lives in the ui block rather than in identity: identity depends on
 * ui, so it can use this; the reverse would not hold.
 */
export function AccessDeniedBase({ cap, message, className }: AccessDeniedProps) {
  return (
    <div className={cn('grid gap-1 py-6', className)} role="status">
      <p className="text-sm font-medium text-foreground">
        {message ?? "You don't have access to this."}
      </p>
      {cap ? (
        <p className="text-xs text-muted-foreground">
          Requires <code className="font-mono">{cap}</code>. Ask someone who can grant it.
        </p>
      ) : null}
    </div>
  );
}
