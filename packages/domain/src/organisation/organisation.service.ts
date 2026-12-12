import { organisationRepository as repo } from './organisation.repository.js';
import { organisationServiceBase as base } from './organisation.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const organisationService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
  /** Its name, or null when there is none of that id (or no id). */
  async nameOf(id: number | null | undefined): Promise<string | null> {
    return id ? ((await base.findById(id))?.name ?? null) : null;
  },
  /** Every name by id, for telling a list of rows what they point at. */
  async names(): Promise<Map<number, string>> {
    return new Map((await repo.findAll()).map((row) => [row.id, row.name]));
  },
};
