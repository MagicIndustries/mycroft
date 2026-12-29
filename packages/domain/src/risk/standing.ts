// Standing permission: for a stretch the operator names, an action that a
// risk rule would hold for them is read against their own terms first, by a
// model that did not do the work. The terms say what goes ahead unasked, what
// still comes to them, and what must not be done at all. Kept as one app-wide
// setting, so it is theirs to write, change and end; past its date it is as
// if it were not there. The operator asked for it on 2026-12-29: work kept
// stopping for approvals while they were away.

export const STANDING_KEY = 'risk.standingPermission';

export interface Standing {
  /** When it ends: an ISO date and time. */
  until: string;
  /** The operator's terms, in their words. */
  terms: string;
}

/** The standing permission in force at `now`, or null when there is none or it has ended. */
export function readStanding(stored: Record<string, unknown>, now: Date): Standing | null {
  const value = stored[STANDING_KEY];
  if (!value || typeof value !== 'object') return null;
  const { until, terms } = value as Record<string, unknown>;
  if (typeof until !== 'string' || typeof terms !== 'string' || !terms.trim()) return null;
  const ends = Date.parse(until);
  if (Number.isNaN(ends) || ends <= now.getTime()) return null;
  return { until, terms };
}
