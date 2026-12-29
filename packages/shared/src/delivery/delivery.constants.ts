// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the delivery table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const DELIVERY_STAGE = [
  'built',
  'pushed',
  'checks_running',
  'checks_failed',
  'reviewing',
  'review_failed',
  'delivered',
  'stuck',
] as const;
export type DeliveryStage = (typeof DELIVERY_STAGE)[number];

export const DELIVERY_CHECKS = ['none', 'pending', 'passed', 'failed'] as const;
export type DeliveryChecks = (typeof DELIVERY_CHECKS)[number];

export const DELIVERY_REVIEW = ['passed', 'failed', 'unsure'] as const;
export type DeliveryReview = (typeof DELIVERY_REVIEW)[number];

// The shapes of the delivery's jsonb columns. Plain types, here so the table
// can name them without importing the schema layer.

/** One CI check run seen on the delivered commit. */
export interface DeliveryCheckRun {
  name: string;
  state: 'passed' | 'failed' | 'pending' | 'skipped';
  url?: string;
}

/** What the independent reviewer said about the work. */
export interface DeliveryReviewNotes {
  summary: string;
  findings: { severity: 'blocker' | 'concern' | 'nit'; where?: string; issue: string }[];
  /**
   * Where the work knowingly does something other than, less than or more
   * than what was asked, and why. Said to the operator as changes made to
   * their request, not as concerns (the operator, 2026-12-27).
   */
  adjustments?: { what: string; why: string }[];
  /** What nobody has checked yet that a later stage can (speed on real data, on a device). */
  unchecked?: string[];
}
