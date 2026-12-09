import { initContract } from '@ts-rest/core';
import { initTsrReactQuery } from '@ts-rest/react-query/v5';
import { modulesContract } from './tsr.gen.js';
import { tsrOptions } from './auth.js';

const c = initContract();

// One tsr for the whole app: contract changes type-error every call site.
// Model modules register via tsr.gen.ts (hodor sync — no manual edit);
// block contracts (e.g. identity's auth/users) are added here by the block.
export const tsr = initTsrReactQuery(c.router({ ...modulesContract }), tsrOptions);
