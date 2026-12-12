import { accessRequestRepository as repo } from './accessRequest.repository.js';
import { accessRequestServiceBase as base } from './accessRequest.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const accessRequestService = {
  ...base,
  // -- custom domain methods below --
  findPending: () => repo.findPending(),
};
