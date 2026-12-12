import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { errorBody } from '@hodor/core/contract';
import { instructionPartContractBase } from './instructionPart.contract.base.js';
import {
  InstructionPartCreateSchema,
  InstructionPartSchema,
  InstructionPartUpdateSchema,
} from './instructionPart.schemas.js';

// Owned forever. Saving a part with a changed body makes its next version, so
// the generated create and update gain a 409 for a taken name, and a part is
// put away by retiring it (its versions, and what sessions ran with, stay).

const c = initContract();
const id = z.object({ id: z.coerce.number().int() });

export const instructionPartContract = c.router({
  ...instructionPartContractBase,
  create: {
    method: 'POST',
    path: '/instructionParts',
    body: InstructionPartCreateSchema,
    responses: { 201: InstructionPartSchema, 409: errorBody, 422: errorBody },
  },
  update: {
    method: 'PATCH',
    path: '/instructionParts/:id',
    pathParams: id,
    body: InstructionPartUpdateSchema.extend({ note: z.string().nullable().optional() }),
    responses: { 200: InstructionPartSchema, 404: errorBody, 409: errorBody, 422: errorBody },
  },
  retire: {
    method: 'POST',
    path: '/instructionParts/:id/retire',
    pathParams: id,
    body: c.noBody(),
    responses: { 200: InstructionPartSchema, 404: errorBody },
  },
});
