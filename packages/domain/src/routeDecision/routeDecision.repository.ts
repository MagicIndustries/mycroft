import { routeDecisionRepositoryBase as base } from './routeDecision.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// routeDecision table; override base methods by redefining them (base.method() delegates).

export const routeDecisionRepository = {
  ...base,
  // -- custom queries below --
};
