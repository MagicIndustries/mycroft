import { tsr } from '../../tsr.js';

// The module's typed client slice. hodor sync registers 'parkedItems' in
// tsr.gen.ts from this module's existence — no manual tsr.ts edit.

export const parkedItemApi = tsr.parkedItems;
