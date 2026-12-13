// How a recorded decision is told to a session. Pure.

export interface DecisionFacts {
  id: number;
  title: string;
  kind: string;
  decision: string;
  review: string;
  reviewNote: string | null;
}

const STANDING: Record<string, string> = {
  unreviewed: 'not yet reviewed by the operator',
  confirmed: 'confirmed by the operator',
  wrong: 'MARKED WRONG by the operator: do not follow it',
  superseded: 'superseded: no longer in force',
};

export function decisionLine(row: DecisionFacts): string {
  const standing = STANDING[row.review] ?? row.review;
  const note = row.reviewNote ? ` The operator's note: ${row.reviewNote.trim()}` : '';
  return `#${row.id} ${row.title} (${row.kind}; ${standing}).${note}\n${row.decision.trim()}`;
}
