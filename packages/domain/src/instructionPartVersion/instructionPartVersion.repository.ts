import { instructionPartVersionRepositoryBase as base } from './instructionPartVersion.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// instructionPartVersion table; override base methods by redefining them (base.method() delegates).

export const instructionPartVersionRepository = {
  ...base,
  // -- custom queries below --
};
