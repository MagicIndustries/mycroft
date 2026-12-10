import { roleRepositoryBase as base } from './role.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// role/permission/rolePermission tables; the base is a deliberate grammar
// exception (see its header) — do not add lean-12 methods here either.

export const roleRepository = {
  ...base,
  // -- custom queries below --
};
