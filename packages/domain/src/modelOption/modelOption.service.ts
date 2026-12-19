import { modelOptionRepository as repo } from './modelOption.repository.js';
import { modelOptionServiceBase as base } from './modelOption.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const modelOptionService = {
  ...base,
  // -- custom domain methods below --
  findEnabled: () => repo.findEnabled(),
  findByName: (name: string) => repo.findOne({ name }),
  findAll: () => repo.findAll(),
};
