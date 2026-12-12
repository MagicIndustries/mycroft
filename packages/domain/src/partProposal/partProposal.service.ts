import { partProposalRepository as repo } from './partProposal.repository.js';
import { partProposalServiceBase as base } from './partProposal.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const partProposalService = {
  ...base,
  // -- custom domain methods below --
  findHeld: () => repo.findHeld(),
};
