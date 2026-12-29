import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { operatorQuestionRepositoryBase as base } from './operatorQuestion.repository.base.js';
import { operatorQuestion, type OperatorQuestionRow } from './operatorQuestion.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// operatorQuestion table; override base methods by redefining them (base.method() delegates).

export const operatorQuestionRepository = {
  ...base,
  // -- custom queries below --
  /** Every question asked in these threads, oldest first. */
  findForThreads(ids: number[]): Promise<OperatorQuestionRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(operatorQuestion)
      .where(inArray(operatorQuestion.thread_id, ids))
      .orderBy(asc(operatorQuestion.id));
  },
  /** The questions nobody has answered yet, oldest first. */
  findOpen(): Promise<OperatorQuestionRow[]> {
    return db
      .select()
      .from(operatorQuestion)
      .where(eq(operatorQuestion.status, 'open'))
      .orderBy(asc(operatorQuestion.id));
  },
  /** The open questions of one thread. */
  findOpenForThread(threadId: number): Promise<OperatorQuestionRow[]> {
    return db
      .select()
      .from(operatorQuestion)
      .where(and(eq(operatorQuestion.thread_id, threadId), eq(operatorQuestion.status, 'open')))
      .orderBy(asc(operatorQuestion.id));
  },
  /** The open questions sessions asked, among these sessions. */
  findOpenForSessions(sessionIds: number[]): Promise<OperatorQuestionRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(operatorQuestion)
      .where(
        and(inArray(operatorQuestion.session_id, sessionIds), eq(operatorQuestion.status, 'open')),
      )
      .orderBy(asc(operatorQuestion.id));
  },
};
