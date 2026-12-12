import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import { secretContractBase } from './secret.contract.base.js';
import {
  SecretDescribeSchema,
  SecretQuerySchema,
  SecretRotateSchema,
  SecretStoreSchema,
  SecretSummarySchema,
} from './secret.schemas.js';

// Owned forever. The generated routes are replaced where they would carry a
// secret's reference or take one: this API says what a secret is and never
// what its value is, and there is no route that returns a value.

const c = initContract();
const id = z.object({ id: z.coerce.number().int() });

export const secretContract = c.router({
  ...secretContractBase,
  list: {
    method: 'GET',
    path: '/secrets',
    query: SecretQuerySchema,
    responses: { 200: listResponse(SecretSummarySchema) },
  },
  get: {
    method: 'GET',
    path: '/secrets/:id',
    pathParams: id,
    responses: { 200: SecretSummarySchema, 404: errorBody },
  },
  create: {
    method: 'POST',
    path: '/secrets',
    body: SecretStoreSchema,
    responses: { 201: SecretSummarySchema, 409: errorBody, 422: errorBody },
  },
  update: {
    method: 'PATCH',
    path: '/secrets/:id',
    pathParams: id,
    body: SecretDescribeSchema,
    responses: { 200: SecretSummarySchema, 404: errorBody, 409: errorBody, 422: errorBody },
  },
  rotate: {
    method: 'POST',
    path: '/secrets/:id/rotate',
    pathParams: id,
    body: SecretRotateSchema,
    responses: { 200: SecretSummarySchema, 404: errorBody, 409: errorBody, 422: errorBody },
  },
  retire: {
    method: 'POST',
    path: '/secrets/:id/retire',
    pathParams: id,
    body: c.noBody(),
    responses: { 200: SecretSummarySchema, 404: errorBody },
  },
});
