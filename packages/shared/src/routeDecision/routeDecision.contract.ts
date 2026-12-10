import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { routeDecisionContractBase } from './routeDecision.contract.base.js';
import { RouteRequestSchema, RouteSuggestionSchema } from './routeDecision.schemas.js';

// Owned forever. The base is the read-only log of what the router decided;
// `suggest` asks it a question.

const c = initContract();

export const routeDecisionContract = c.router({
  ...routeDecisionContractBase,
  suggest: {
    method: 'POST',
    path: '/console/routes',
    body: RouteRequestSchema,
    // 409: the router could not choose (no models enabled, or the judge failed).
    responses: { 201: RouteSuggestionSchema, 409: errorBody, 422: errorBody },
  },
});
