import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync reads `tsr.auth` here and
// registers authContract under 'auth' in tsr.gen.ts — no manual tsr.ts edit.

export const authApi = tsr.auth;
