import { initContract } from '@ts-rest/core';
import { ConflictViewsSchema } from './conflictView.js';
import { mergeConflictContractBase } from './mergeConflict.contract.base.js';

// Owned forever. The base is the record admin; `views` is what the console
// reads: every conflict with the names of what it points at.

const c = initContract();

export const mergeConflictContract = c.router({
  ...mergeConflictContractBase,
  views: {
    method: 'GET',
    path: '/console/conflicts',
    responses: { 200: ConflictViewsSchema },
  },
});
