import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync reads `tsr.roles` here and
// registers roleContract under 'roles' in tsr.gen.ts — no manual tsr.ts edit.

export const roleApi = tsr.roles;
