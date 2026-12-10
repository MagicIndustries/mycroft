import { passwordResetRepositoryBase as base } from './password-reset.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// passwordReset table; override base methods by redefining them.

export const passwordResetRepository = {
  ...base,
  // -- custom queries below --
};
