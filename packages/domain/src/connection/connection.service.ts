import { connectionRepository as repo } from './connection.repository.js';
import { connectionServiceBase as base } from './connection.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const connectionService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
