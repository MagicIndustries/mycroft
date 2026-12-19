import { modelTrialRepository as repo } from './modelTrial.repository.js';
import { modelTrialServiceBase as base } from './modelTrial.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const modelTrialService = {
  ...base,
  // -- custom domain methods below --
  findForRun: (run: string) => repo.findForRun(run),
  latestRun: () => repo.latestRun(),
};
