// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).

/**
 * ChipsField's set rules — pure so they're tested without a DOM. Chips
 * are freeform strings: trimmed, case-insensitively deduped (first-seen
 * casing wins), optionally validated on the way in.
 */

/** Split pasted/typed text into chip candidates (comma / whitespace / newline). */
export function explodeChipsBase(raw: string): string[] {
  return raw
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

export interface MergeChipsResult {
  chips: string[];
  /** Candidates the validator refused, with its reason. */
  rejected: Array<{ chip: string; reason: string }>;
}

/**
 * Fold candidates into an existing chip set: trims, drops case-insensitive
 * duplicates (existing casing wins), and applies the optional validator —
 * a returned string is the rejection reason, undefined admits the chip.
 */
export function mergeChipsBase(
  existing: readonly string[],
  incoming: readonly string[],
  validate?: (chip: string) => string | undefined,
): MergeChipsResult {
  const chips = [...existing];
  const seen = new Set(existing.map((chip) => chip.toLowerCase()));
  const rejected: MergeChipsResult['rejected'] = [];
  for (const candidate of incoming) {
    const chip = candidate.trim();
    if (chip === '' || seen.has(chip.toLowerCase())) continue;
    const reason = validate?.(chip);
    if (reason !== undefined) {
      rejected.push({ chip, reason });
      continue;
    }
    seen.add(chip.toLowerCase());
    chips.push(chip);
  }
  return { chips, rejected };
}
