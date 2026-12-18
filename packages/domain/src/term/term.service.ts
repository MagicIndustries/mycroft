import { termRepository as repo } from './term.repository.js';
import { termServiceBase as base } from './term.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const termService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
