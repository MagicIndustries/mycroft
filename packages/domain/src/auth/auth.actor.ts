import type { ResolveActor } from '@hodor/core';
import { authService } from './auth.service.js';

// The request type comes off the seam so domain needs no fastify dependency.
type ActorRequest = Parameters<ResolveActor>[0];

export function bearerToken(request: ActorRequest): string | null {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length);
}

/**
 * The identity block's Actor resolver. Wire it in packages/server/src/main.ts:
 *
 *   import { resolveActor } from '@app/domain/auth/auth.actor.js';
 *   const server = await createServer(config, { apis, consumers, resolveActor });
 */
export const resolveActor: ResolveActor = async (request) => {
  const token = bearerToken(request);
  if (!token) return null;
  return authService.actorFromToken(token);
};
