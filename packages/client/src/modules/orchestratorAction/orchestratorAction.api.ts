import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'orchestratorActions' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const orchestratorActionApi = tsr.orchestratorActions;
