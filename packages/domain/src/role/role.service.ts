import { roleServiceBase as base } from './role.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const roleService = {
  ...base,
  // -- custom domain methods below --
};
