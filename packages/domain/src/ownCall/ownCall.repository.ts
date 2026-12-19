import { ownCallRepositoryBase as base } from './ownCall.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// ownCall table; override base methods by redefining them (base.method() delegates).

export const ownCallRepository = {
  ...base,
  // -- custom queries below --
};
