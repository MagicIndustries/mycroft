import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'repos' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const repoApi = tsr.repos;
