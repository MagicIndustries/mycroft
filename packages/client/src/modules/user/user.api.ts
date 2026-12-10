import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync reads `tsr.users` here and
// registers userContract under 'users' in tsr.gen.ts — no manual tsr.ts edit.

export const userApi = tsr.users;
