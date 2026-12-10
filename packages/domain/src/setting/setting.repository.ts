import { settingRepositoryBase as base } from './setting.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// setting table; override base methods by redefining them (base.method() delegates).

export const settingRepository = {
  ...base,
  // -- custom queries below --
};
