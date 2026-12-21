import type { QuestionOption, QuestionView } from '@app/shared/operatorQuestion/question.js';
import type { OperatorQuestionRow } from '../operatorQuestion/operatorQuestion.table.js';

// A question as the console shows it. Pure; kept apart from the service so the
// thread history can draw questions without depending on what answers them.

/** A question's options as stored; anything malformed reads as none. */
export const optionsOf = (row: Pick<OperatorQuestionRow, 'options'>): QuestionOption[] =>
  Array.isArray(row.options) ? (row.options as QuestionOption[]) : [];

export const questionView = (row: OperatorQuestionRow): QuestionView => ({
  id: row.id,
  question: row.question,
  options: optionsOf(row),
  recommended: row.recommended === null ? null : Number(row.recommended),
  blocking: row.blocking,
  status: row.status,
  answer: row.answer,
  outcome: row.outcome,
});
