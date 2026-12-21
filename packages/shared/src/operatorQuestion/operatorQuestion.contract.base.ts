// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  OperatorQuestionSchema, OperatorQuestionCreateSchema, OperatorQuestionUpdateSchema, OperatorQuestionQuerySchema,
} from './operatorQuestion.schemas.js';

const c = initContract();

export const operatorQuestionContractBase = c.router({
  list: {
    method: 'GET', path: '/operatorQuestions',
    query: OperatorQuestionQuerySchema,
    responses: { 200: listResponse(OperatorQuestionSchema) },
  },
  get: {
    method: 'GET', path: '/operatorQuestions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: OperatorQuestionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/operatorQuestions',
    body: OperatorQuestionCreateSchema,
    responses: { 201: OperatorQuestionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/operatorQuestions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: OperatorQuestionUpdateSchema,
    responses: { 200: OperatorQuestionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/operatorQuestions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
