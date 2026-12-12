// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  InstructionPartVersionSchema, InstructionPartVersionCreateSchema, InstructionPartVersionUpdateSchema, InstructionPartVersionQuerySchema,
} from './instructionPartVersion.schemas.js';

const c = initContract();

export const instructionPartVersionContractBase = c.router({
  list: {
    method: 'GET', path: '/instructionPartVersions',
    query: InstructionPartVersionQuerySchema,
    responses: { 200: listResponse(InstructionPartVersionSchema) },
  },
  get: {
    method: 'GET', path: '/instructionPartVersions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: InstructionPartVersionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/instructionPartVersions',
    body: InstructionPartVersionCreateSchema,
    responses: { 201: InstructionPartVersionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/instructionPartVersions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: InstructionPartVersionUpdateSchema,
    responses: { 200: InstructionPartVersionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/instructionPartVersions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
