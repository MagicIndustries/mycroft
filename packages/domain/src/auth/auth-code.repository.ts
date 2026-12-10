import { authCodeRepositoryBase as base } from './auth-code.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// authCode table; override base methods by redefining them.

export const authCodeRepository = {
  ...base,
  // -- custom queries below --
};
