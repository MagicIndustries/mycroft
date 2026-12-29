import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'sessionReplacements' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const sessionReplacementApi = tsr.sessionReplacements;
