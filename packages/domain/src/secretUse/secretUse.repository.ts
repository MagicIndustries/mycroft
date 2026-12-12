import { secretUseRepositoryBase as base } from './secretUse.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// secretUse table; override base methods by redefining them (base.method() delegates).

export const secretUseRepository = {
  ...base,
  // -- custom queries below --
};
