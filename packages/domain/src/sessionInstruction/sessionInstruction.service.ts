import { sessionInstructionRepository as repo } from './sessionInstruction.repository.js';
import { sessionInstructionServiceBase as base } from './sessionInstruction.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const sessionInstructionService = {
  ...base,
  // -- custom domain methods below --
  findForSession: (session_id: number) => repo.findForSession(session_id),
};
