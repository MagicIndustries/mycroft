import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'repoNeeds' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const repoNeedApi = tsr.repoNeeds;
