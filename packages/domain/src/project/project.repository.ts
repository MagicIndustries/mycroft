import { projectRepositoryBase as base } from './project.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// project table; override base methods by redefining them (base.method() delegates).

export const projectRepository = {
  ...base,
  // -- custom queries below --
};
