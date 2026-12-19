import { modelPreferenceRepository as repo } from './modelPreference.repository.js';
import { modelPreferenceServiceBase as base } from './modelPreference.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const modelPreferenceService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
  everSeeded: () => repo.everSeeded(),
};
