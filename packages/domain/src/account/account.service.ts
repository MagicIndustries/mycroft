import { accountRepository as repo } from './account.repository.js';
import { accountServiceBase as base } from './account.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const accountService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
  findDefaultLogin: () => repo.findDefaultLogin(),
  findByLogin: (login: string) => repo.findByLogin(login),
};
