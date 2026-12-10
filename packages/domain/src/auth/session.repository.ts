import { sessionRepositoryBase as base } from './session.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// session table; override base methods by redefining them (base.method() delegates).

export const sessionRepository = {
  ...base,
  // -- custom queries below --
};
