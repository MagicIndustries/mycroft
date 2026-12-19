import { quotaReadingRepository as repo } from './quotaReading.repository.js';
import { quotaReadingServiceBase as base } from './quotaReading.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const quotaReadingService = {
  ...base,
  // -- custom domain methods below --
  findLatest: (accountIds: number[]) => repo.findLatest(accountIds),
};
