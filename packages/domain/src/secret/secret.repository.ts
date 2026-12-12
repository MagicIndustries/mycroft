import { secretRepositoryBase as base } from './secret.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// secret table; override base methods by redefining them (base.method() delegates).

export const secretRepository = {
  ...base,
  // -- custom queries below --
};
