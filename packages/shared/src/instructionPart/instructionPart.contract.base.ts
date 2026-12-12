// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  InstructionPartSchema, InstructionPartCreateSchema, InstructionPartUpdateSchema, InstructionPartQuerySchema,
} from './instructionPart.schemas.js';

const c = initContract();

export const instructionPartContractBase = c.router({
  list: {
    method: 'GET', path: '/instructionParts',
    query: InstructionPartQuerySchema,
    responses: { 200: listResponse(InstructionPartSchema) },
  },
  get: {
    method: 'GET', path: '/instructionParts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: InstructionPartSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/instructionParts',
    body: InstructionPartCreateSchema,
    responses: { 201: InstructionPartSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/instructionParts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: InstructionPartUpdateSchema,
    responses: { 200: InstructionPartSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/instructionParts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
