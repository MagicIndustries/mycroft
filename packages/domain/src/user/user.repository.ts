import { userRepositoryBase as base } from './user.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// user table; override base methods by redefining them (base.method() delegates).

export const userRepository = {
  ...base,
  // -- custom queries below --
};
