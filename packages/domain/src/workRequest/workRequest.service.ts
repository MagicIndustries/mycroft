import { workRequestRepository as repo } from './workRequest.repository.js';
import { workRequestServiceBase as base } from './workRequest.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const workRequestService = {
  ...base,
  // -- custom domain methods below --
  findHeld: () => repo.findHeld(),
};
