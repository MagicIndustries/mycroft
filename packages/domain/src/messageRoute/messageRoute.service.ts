import { messageRouteRepository as repo } from './messageRoute.repository.js';
import { messageRouteServiceBase as base } from './messageRoute.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const messageRouteService = {
  ...base,
  // -- custom domain methods below --
  findActive: () => repo.findActive(),
};
