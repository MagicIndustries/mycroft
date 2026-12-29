import { operatorQuestionRepository as repo } from './operatorQuestion.repository.js';
import { operatorQuestionServiceBase as base } from './operatorQuestion.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const operatorQuestionService = {
  ...base,
  // -- custom domain methods below --
  findForThreads: (ids: number[]) => repo.findForThreads(ids),
  findOpen: () => repo.findOpen(),
  findOpenForThread: (threadId: number) => repo.findOpenForThread(threadId),
  findOpenForSessions: (sessionIds: number[]) => repo.findOpenForSessions(sessionIds),
};
