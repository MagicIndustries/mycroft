import { briefAmendmentRepository as repo } from './briefAmendment.repository.js';
import { briefAmendmentServiceBase as base } from './briefAmendment.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const briefAmendmentService = {
  ...base,
  // -- custom domain methods below --
  findForBrief: (briefId: number) => repo.findForBrief(briefId),
};
