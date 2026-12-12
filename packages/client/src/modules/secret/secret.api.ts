import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'secrets' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const secretApi = tsr.secrets;
