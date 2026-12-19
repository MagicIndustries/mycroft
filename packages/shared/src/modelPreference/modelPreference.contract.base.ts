// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ModelPreferenceSchema, ModelPreferenceCreateSchema, ModelPreferenceUpdateSchema, ModelPreferenceQuerySchema,
} from './modelPreference.schemas.js';

const c = initContract();

export const modelPreferenceContractBase = c.router({
  list: {
    method: 'GET', path: '/modelPreferences',
    query: ModelPreferenceQuerySchema,
    responses: { 200: listResponse(ModelPreferenceSchema) },
  },
  get: {
    method: 'GET', path: '/modelPreferences/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ModelPreferenceSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/modelPreferences',
    body: ModelPreferenceCreateSchema,
    responses: { 201: ModelPreferenceSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/modelPreferences/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ModelPreferenceUpdateSchema,
    responses: { 200: ModelPreferenceSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/modelPreferences/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
