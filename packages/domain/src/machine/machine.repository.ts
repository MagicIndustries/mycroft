import { machineRepositoryBase as base } from './machine.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// machine table; override base methods by redefining them (base.method() delegates).

export const machineRepository = {
  ...base,
  // -- custom queries below --
};
