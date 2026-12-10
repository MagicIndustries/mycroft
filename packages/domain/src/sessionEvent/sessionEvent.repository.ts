import { sessionEventRepositoryBase as base } from './sessionEvent.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionEvent table; override base methods by redefining them (base.method() delegates).

export const sessionEventRepository = {
  ...base,
  // -- custom queries below --
};
